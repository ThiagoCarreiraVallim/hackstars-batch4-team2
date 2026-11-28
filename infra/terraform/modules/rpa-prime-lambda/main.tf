# RPA do Prime em Lambda (imagem de container com Chromium) + agendamento.
# Implantação: 1) apply sem image_uri (cria ECR e segredo); 2) envie a imagem e preencha o
# segredo à mão; 3) apply com image_uri (cria a função e os agendamentos).

data "aws_caller_identity" "current" {}

locals {
  function_name = "${var.name}-rpa-prime"
  deploy        = var.image_uri != null
}

resource "aws_ecr_repository" "this" {
  name                 = local.function_name
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_ecr_lifecycle_policy" "this" {
  repository = aws_ecr_repository.this.name

  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Mantém só as 5 imagens mais recentes"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 5
      }
      action = { type = "expire" }
    }]
  })
}

# Só o recipiente do segredo. O valor (JSON com PRIME_USER, PRIME_PASS, PRIME_CLIENTES e
# PRIME_CLIENTE_PRECOS) é colocado à mão, nunca no Terraform nem no state.
resource "aws_secretsmanager_secret" "prime" {
  name                    = "${var.name}/rpa-prime/credenciais"
  description             = "Login e empresas do RPA do Prime (JSON: PRIME_USER, PRIME_PASS, PRIME_CLIENTES, PRIME_CLIENTE_PRECOS)."
  recovery_window_in_days = 7
}

data "aws_iam_policy_document" "assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "lambda" {
  name               = "${local.function_name}-lambda"
  assume_role_policy = data.aws_iam_policy_document.assume.json
}

resource "aws_iam_role_policy_attachment" "logs" {
  role       = aws_iam_role.lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

data "aws_iam_policy_document" "lambda" {
  statement {
    sid       = "GravarColetas"
    actions   = ["s3:PutObject"]
    resources = ["${var.bucket_arn}/${var.s3_prefix}*"]
  }

  statement {
    sid       = "LerCredenciais"
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [aws_secretsmanager_secret.prime.arn]
  }
}

resource "aws_iam_role_policy" "lambda" {
  name   = "coletas"
  role   = aws_iam_role.lambda.id
  policy = data.aws_iam_policy_document.lambda.json
}

resource "aws_cloudwatch_log_group" "this" {
  name              = "/aws/lambda/${local.function_name}"
  retention_in_days = var.log_retention_days
}

resource "aws_lambda_function" "this" {
  count = local.deploy ? 1 : 0

  function_name = local.function_name
  role          = aws_iam_role.lambda.arn
  package_type  = "Image"
  image_uri     = var.image_uri
  architectures = ["x86_64"]
  memory_size   = var.memory_mb
  timeout       = var.timeout_seconds

  ephemeral_storage {
    size = 1024
  }

  environment {
    variables = {
      S3_BUCKET       = var.bucket_name
      PRIME_SECRET_ID = aws_secretsmanager_secret.prime.name
      HEADLESS        = "1"
    }
  }

  depends_on = [aws_cloudwatch_log_group.this, aws_iam_role_policy_attachment.logs]
}

# EventBridge Scheduler com fuso de São Paulo (sem conversão manual para UTC).
data "aws_iam_policy_document" "scheduler_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["scheduler.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }
}

resource "aws_iam_role" "scheduler" {
  count = local.deploy ? 1 : 0

  name               = "${local.function_name}-scheduler"
  assume_role_policy = data.aws_iam_policy_document.scheduler_assume.json
}

resource "aws_iam_role_policy" "scheduler" {
  count = local.deploy ? 1 : 0

  name = "invocar-funcao"
  role = aws_iam_role.scheduler[0].id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "lambda:InvokeFunction"
      Resource = aws_lambda_function.this[0].arn
    }]
  })
}

resource "aws_scheduler_schedule" "this" {
  for_each = local.deploy ? var.schedules : {}

  name                         = "${local.function_name}-${each.key}"
  schedule_expression          = each.value.cron
  schedule_expression_timezone = var.schedule_timezone
  state                        = var.schedules_enabled ? "ENABLED" : "DISABLED"

  flexible_time_window {
    mode = "OFF"
  }

  target {
    arn      = aws_lambda_function.this[0].arn
    role_arn = aws_iam_role.scheduler[0].arn
    input    = jsonencode({ coleta = each.value.coleta })

    # Uma tentativa só: repetir a coleta sozinho aumentaria o risco de bloqueio no site.
    retry_policy {
      maximum_retry_attempts = 0
    }
  }
}
