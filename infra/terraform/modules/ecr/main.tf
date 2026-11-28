# Repositórios de imagem do app (web, api, agent) no ECR, privados.
#   - Scan de vulnerabilidade no push (básico, sem custo).
#   - Lifecycle: guarda só as últimas `keep_images` imagens de cada repositório.
#   - Tags mutáveis: o CI publica <sha> (imutável na prática) e `main` (move a cada push).

resource "aws_ecr_repository" "this" {
  for_each = toset(var.repositories)

  name                 = "${var.name}/${each.key}"
  image_tag_mutability = "MUTABLE"
  force_delete         = var.force_delete

  image_scanning_configuration {
    scan_on_push = true
  }

  encryption_configuration {
    encryption_type = "AES256"
  }

  tags = { Name = "${var.name}/${each.key}" }
}

resource "aws_ecr_lifecycle_policy" "this" {
  for_each = aws_ecr_repository.this

  repository = each.value.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Guarda so as ultimas ${var.keep_images} imagens"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = var.keep_images
      }
      action = { type = "expire" }
    }]
  })
}
