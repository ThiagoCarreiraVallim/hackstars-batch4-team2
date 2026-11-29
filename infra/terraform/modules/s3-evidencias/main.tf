# Bucket das evidências (fotos dos checklists, PDFs do fechamento).
#
# Integridade (R5), em camadas:
#   - o banco guarda chave do objeto + SHA-256 + data + GPS + responsável;
#   - o app envia o mesmo hash em x-amz-checksum-sha256 e o S3 recusa upload corrompido;
#   - versionamento: sobrescrever cria versão nova, a anterior continua lá;
#   - Object Lock (WORM): cada versão fica protegida contra exclusão por object_lock_days;
#   - o app não tem permissão de apagar nada (modules/iam-app).

resource "aws_s3_bucket" "this" {
  bucket              = var.bucket_name
  force_destroy       = false
  object_lock_enabled = var.object_lock_enabled

  tags = { Name = var.bucket_name, dados = "evidencias" }
}

# Sem ACL: o dono do bucket é dono de todo objeto.
resource "aws_s3_bucket_ownership_controls" "this" {
  bucket = aws_s3_bucket.this.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_public_access_block" "this" {
  bucket = aws_s3_bucket.this.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "this" {
  bucket = aws_s3_bucket.this.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "this" {
  bucket = aws_s3_bucket.this.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = var.kms_key_arn == null ? "AES256" : "aws:kms"
      kms_master_key_id = var.kms_key_arn
    }
    bucket_key_enabled = var.kms_key_arn != null
  }
}

resource "aws_s3_bucket_object_lock_configuration" "this" {
  count = var.object_lock_enabled ? 1 : 0

  bucket = aws_s3_bucket.this.id

  rule {
    default_retention {
      mode = var.object_lock_mode
      days = var.object_lock_days
    }
  }

  depends_on = [aws_s3_bucket_versioning.this]
}

resource "aws_s3_bucket_lifecycle_configuration" "this" {
  bucket = aws_s3_bucket.this.id

  rule {
    id     = "limpeza"
    status = "Enabled"

    filter {}

    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }

    # Versões substituídas ou apagadas somem depois deste prazo (o Object Lock vale antes).
    noncurrent_version_expiration {
      noncurrent_days = var.noncurrent_version_days
    }

    expiration {
      expired_object_delete_marker = true
    }
  }

  dynamic "rule" {
    for_each = var.transition_to_ia_days == null ? [] : [var.transition_to_ia_days]

    content {
      id     = "acesso-raro"
      status = "Enabled"

      filter {}

      transition {
        days          = rule.value
        storage_class = "STANDARD_IA"
      }
    }
  }

  # Retenção configurável (LGPD, R1): depois do prazo a versão atual vira não corrente e
  # é apagada pela regra "limpeza".
  dynamic "rule" {
    for_each = var.retention_days == null ? [] : [var.retention_days]

    content {
      id     = "retencao"
      status = "Enabled"

      filter {}

      expiration {
        days = rule.value
      }
    }
  }

  # Relatórios e gráficos do agente (#102): arquivos de baixar uma vez, com link de 15 min.
  # Somem do bucket depois de temporary_expiration_days; a versão antiga sai no dia seguinte
  # (com Object Lock, só depois do prazo de proteção, que o S3 respeita sozinho).
  dynamic "rule" {
    for_each = var.temporary_expiration_days == null ? [] : [var.temporary_expiration_days]

    content {
      id     = "relatorios-temporarios"
      status = "Enabled"

      filter {
        prefix = var.temporary_prefix
      }

      expiration {
        days = rule.value
      }

      noncurrent_version_expiration {
        noncurrent_days = 1
      }
    }
  }

  depends_on = [aws_s3_bucket_versioning.this]
}

# Upload direto do navegador (URL pré-assinada) a partir das origens do app.
resource "aws_s3_bucket_cors_configuration" "this" {
  count = length(var.cors_allowed_origins) > 0 ? 1 : 0

  bucket = aws_s3_bucket.this.id

  cors_rule {
    allowed_methods = ["GET", "HEAD", "PUT", "POST"]
    allowed_origins = var.cors_allowed_origins
    allowed_headers = ["content-type", "content-md5", "x-amz-*"]
    expose_headers  = ["ETag", "x-amz-version-id", "x-amz-checksum-sha256"]
    max_age_seconds = 3000
  }
}

data "aws_iam_policy_document" "bucket" {
  statement {
    sid       = "SomenteHTTPS"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [aws_s3_bucket.this.arn, "${aws_s3_bucket.this.arn}/*"]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket_policy" "this" {
  bucket = aws_s3_bucket.this.id
  policy = data.aws_iam_policy_document.bucket.json

  depends_on = [aws_s3_bucket_public_access_block.this]
}
