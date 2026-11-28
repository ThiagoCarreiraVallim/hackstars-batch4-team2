# ADR 0006 · Deploy na AWS: 1 EC2 com Docker Compose e Caddy

- **Status:** Proposto (aceitar depois do primeiro deploy validado)
- **Atualização (conta do hackathon):** a conta nega SSM, instance profile e OIDC do GitHub.
  O desenho abaixo continua como alvo, mas o deploy atual é: AMI por `data "aws_ami"`,
  segredos em `random_password` gravados no `.env` pelo user-data, S3 com access key (ou
  volume local), host que clona a `main` e builda as imagens (timer de 2 min), SSH só dos
  admins e Postgres em container. Detalhes e trade-offs: `infra/deploy/README.md`.
- **Data:** 2026-11-29

## Contexto

O MVP precisa de uma URL pública com HTTPS para a demo do hackathon: web (Next.js, com o PWA
`/campo`), api (NestJS, ADR 0005), agente de WhatsApp (FastAPI), Evolution API v2 (com
Postgres e Redis próprios), Logto (OIDC e console) e o Postgres do app. O bucket S3 de
evidências e o RDS já existem no Terraform (ADR 0004). Restrições: 48 h, custo baixo, nenhum
domínio comprado, nenhuma chave de acesso estática no CI e nenhum segredo no repositório.

## Decisão

- **Uma EC2 `t4g.medium` (Graviton, 2 vCPU, 4 GiB) em sub-rede pública** com Elastic IP,
  Amazon Linux 2023 e Docker Compose (`infra/deploy/docker-compose.prod.yml`). Módulo
  `app-host`.
- **Caddy na frente**, único serviço com porta publicada (80/443). HTTPS automático por
  HTTP-01 (Let's Encrypt, com ZeroSSL de reserva). Agente, bancos, Redis e mock do Prime ficam
  só na rede interna do Compose; a Evolution chama `http://agente:8000/webhook/evolution`.
- **Domínio gratuito `sslip.io`**: `app.`, `api.`, `auth.`, `auth-admin.` e `wa.` +
  `<ip-com-traços>.sslip.io` resolvem para o Elastic IP sem cadastro. A variável `domain`
  troca por um domínio próprio; o módulo `dns` (Route 53) é opcional e fica desligado.
- **Imagens no ECR** (módulo `ecr`: `frota-dev/web`, `api`, `agent`), arm64, construídas
  em runner nativo `ubuntu-24.04-arm` (gratuito em repositório público).
- **CI por OIDC** (módulo `github-deploy`): a role só aceita a branch `main` do repositório,
  publica no ECR e manda `ssm:SendCommand` para a instância. Deploy = SSM Run Command que
  roda `frota-deploy <sha>` no host (atualiza `infra/deploy` no commit, monta o `.env`,
  `docker compose pull && up -d --wait`). O job de deploy é manual (`workflow_dispatch`) até
  o fluxo ser validado.
- **Acesso à máquina só pelo SSM Session Manager**: sem SSH, sem chave, Security Group só
  com 80/443. IMDSv2 obrigatório.
- **Segredos no SSM Parameter Store** (`/frota/dev/*`, SecureString), criados por uma pessoa
  (`infra/deploy/scripts/criar-segredos.sh` gera os internos). Config sem segredo (domínio,
  registry, bucket, host do RDS) é escrita pelo Terraform no mesmo prefixo. O host monta o
  `.env` na hora do deploy; a senha do RDS vem do Secrets Manager e é relida todo dia (o RDS
  gira a senha a cada 7 dias).
- **Role única do app**: a role do `iam-app` vira instance profile (S3 sem apagar, parâmetros
  do SSM, segredo do RDS) e ganha só `AmazonSSMManagedInstanceCore` e pull no ECR. Os
  containers usam essa role pelo IMDS (hop limit 2), sem `S3_ACCESS_KEY_ID`.
- **Postgres do app**: RDS do ADR 0004 (`enable_rds = true`); com `enable_rds = false`, um
  container `postgres` (perfil `db-local`) no mesmo host.

## Custo aproximado (sa-east-1, on-demand, 730 h/mês)

Preços da API de preços da AWS em 2026-11; confira na [calculadora](https://calculator.aws).

| Recurso                                 | US$/mês |
| --------------------------------------- | ------- |
| EC2 `t4g.medium` (US$ 0,0536/h)         | ~39     |
| IPv4 público / Elastic IP (US$ 0,005/h) | ~3,7    |
| EBS gp3 30 GiB                          | ~4,5    |
| ECR (poucos GB) e SSM Parameter Store   | < 1     |
| Transferência de saída (demo)           | < 2     |
| **Subtotal do host**                    | **~48** |
| RDS `db.t4g.micro` + 20 GiB (se ligado) | ~25–30  |
| **Total com RDS**                       | **~75** |

As 48 h do hackathon custam uns US$ 4–5. `t4g.small` (2 GiB) corta o host pela metade, mas
fica apertado com Logto, Evolution, Next e Nest juntos. Parar a instância fora da demo zera o
custo da EC2 (o disco e o IP continuam cobrados).

## Alternativas

| Opção                          | Por que não agora                                                                                                                                      |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **ECS Fargate + ALB**          | Caminho certo para produção (escala, sem servidor). ALB (~US$ 20/mês) + 8 tasks + NAT ou endpoints de VPC passa de US$ 100/mês e de 1 dia de trabalho. |
| **App Runner**                 | Simples para web e api, mas não roda bem Evolution (WebSocket longo, volume), Redis e os Postgres internos; precisaria de outro lugar para eles.       |
| **Lightsail**                  | Mais barato (~US$ 24/mês por 4 GiB), mas fica fora da VPC do RDS e do IAM por role; o acesso ao S3 voltaria para chave estática.                       |
| **EC2 com SSH e IP no `.env`** | Mais rápido de montar, mas abre a porta 22 e espalha segredo na máquina e no CI.                                                                       |

## Consequências

- Ponto único de falha: se a EC2 cair, tudo cai. Aceito para a demo; backups são do RDS e do
  S3. Os bancos internos (Logto, Evolution, memória do agente) ficam em volumes do EBS sem
  backup automático.
- Rate limit do Let's Encrypt é compartilhado entre os usuários do `sslip.io`; o Caddy cai
  para a ZeroSSL se o LE recusar. Com domínio próprio o problema some.
- O host clona o repositório público para ler `infra/deploy`. Se o repositório virar privado,
  é preciso uma deploy key (ou mandar os arquivos pelo SSM).
- O `apps/api/Dockerfile` precisa construir a partir da raiz do monorepo (mesmo contexto do
  web) e responder `GET /saude` na porta 4000; sem imagem no ECR, o deploy sobe o resto e
  avisa.
- Migrar para ECS depois reaproveita ECR, imagens, role do app, parâmetros do SSM e o RDS.
