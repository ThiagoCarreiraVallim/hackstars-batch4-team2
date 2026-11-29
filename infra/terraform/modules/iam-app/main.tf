# Identidade do app com menor privilégio.
#   - Política "evidencias": listar, ler e enviar objetos só no bucket de evidências. Sem
#     Delete*, sem Put*Acl/Policy e sem PutObjectRetention: o app não apaga nem encurta a
#     proteção de uma evidência (R5). Inclui o Rekognition (DetectLabels/DetectText) para
#     validar as fotos do checklist (F03).
#   - Usuário IAM (opcional): para o app fora da AWS e para dev (S3_ACCESS_KEY_ID). A chave
#     de acesso é criada à mão, fora do Terraform, para o segredo não ir para o state.
#   - Role (opcional): para o app rodando na AWS; criada quando trusted_services não é vazio.
#     Além do S3, lê os parâmetros do app no SSM e os segredos listados em secret_arns.

data "aws_caller_identity" "current" {}

data "aws_region" "current" {}

data "aws_partition" "current" {}

locals {
  create_role    = length(var.trusted_services) > 0
  ssm_path       = trimsuffix(var.ssm_parameter_prefix, "/")
  ssm_arn_prefix = "arn:${data.aws_partition.current.partition}:ssm:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:parameter"
}

data "aws_iam_policy_document" "evidencias" {
  statement {
    sid       = "ListarEvidencias"
    actions   = ["s3:ListBucket"]
    resources = [var.bucket_arn]
  }

  statement {
    sid = "LerEnviarEvidencias"
    actions = [
      "s3:GetObject",
      "s3:GetObjectVersion",
      "s3:GetObjectAttributes",
      "s3:GetObjectVersionAttributes",
      "s3:PutObject",
      "s3:AbortMultipartUpload",
      "s3:ListMultipartUploadParts",
    ]
    resources = ["${var.bucket_arn}/*"]
  }

  # F03: validação das fotos do checklist (DetectLabels + DetectText). O Rekognition não aceita
  # ARN de recurso nessas ações; com S3Object ele lê a foto com esta mesma credencial.
  statement {
    sid       = "ValidarFotosRekognition"
    actions   = ["rekognition:DetectLabels", "rekognition:DetectText"]
    resources = ["*"]
  }
}

resource "aws_iam_policy" "evidencias" {
  name        = "${var.name}-evidencias"
  path        = "/frota/"
  description = "App: ler e enviar evidencias, sem apagar (R5)"
  policy      = data.aws_iam_policy_document.evidencias.json
}

resource "aws_iam_user" "app" {
  count = var.create_user ? 1 : 0

  name = "${var.name}-app"
  path = "/frota/"
}

resource "aws_iam_user_policy_attachment" "app_evidencias" {
  count = var.create_user ? 1 : 0

  user       = aws_iam_user.app[0].name
  policy_arn = aws_iam_policy.evidencias.arn
}

data "aws_iam_policy_document" "assume" {
  count = local.create_role ? 1 : 0

  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = var.trusted_services
    }
  }
}

resource "aws_iam_role" "app" {
  count = local.create_role ? 1 : 0

  name               = "${var.name}-app"
  path               = "/frota/"
  description        = "App do ${var.name} rodando na AWS"
  assume_role_policy = data.aws_iam_policy_document.assume[0].json
}

resource "aws_iam_role_policy_attachment" "app_evidencias" {
  count = local.create_role ? 1 : 0

  role       = aws_iam_role.app[0].name
  policy_arn = aws_iam_policy.evidencias.arn
}

data "aws_iam_policy_document" "runtime" {
  statement {
    sid     = "LerParametrosDoApp"
    actions = ["ssm:GetParameter", "ssm:GetParameters", "ssm:GetParametersByPath"]
    resources = [
      "${local.ssm_arn_prefix}${local.ssm_path}",
      "${local.ssm_arn_prefix}${local.ssm_path}/*",
    ]
  }

  dynamic "statement" {
    for_each = length(var.secret_arns) > 0 ? [1] : []

    content {
      sid       = "LerSegredosDoApp"
      actions   = ["secretsmanager:GetSecretValue", "secretsmanager:DescribeSecret"]
      resources = var.secret_arns
    }
  }
}

resource "aws_iam_role_policy" "app_runtime" {
  count = local.create_role ? 1 : 0

  name   = "runtime"
  role   = aws_iam_role.app[0].id
  policy = data.aws_iam_policy_document.runtime.json
}
