# rpa-prime

Coleta dados do sistema Prime (Playwright, navegador de verdade) e grava no S3.

| Coleta        | Empresas                                                     | Quando (horário de Brasília) |
| ------------- | ------------------------------------------------------------ | ---------------------------- |
| `veiculos`    | todas de `PRIME_CLIENTES`                                    | 1x por dia, 05:00            |
| `precos_rede` | só `PRIME_CLIENTE_PRECOS` (a tabela é igual no mesmo estado) | 05:15, 10:00 e 16:00         |

Saída no S3: `dados_prime/<codigo> - <nome>/<coleta>/AAAA-MM-DD/HHMM/`.

Nenhum dado sensível fica no código: login, empresas e bucket vêm do `.env` (local) ou do
segredo do Secrets Manager (Lambda). Modelo em `.env.example`.

## Local

```
python -m venv .venv && .venv/bin/pip install -r requirements.txt && .venv/bin/playwright install chromium
cp .env.example .env   # preencha os valores
.venv/bin/python rodar_todos.py veiculos     # ou precos_rede, ou sem argumento
```

`HEADLESS=0` mostra o navegador, `VIDEO=1` grava vídeo, `S3_UPLOAD=0` não envia ao S3.
No Windows use `.venv\Scripts\...`; `rodar.bat veiculos` ou `rodar.bat precos_rede` servem para o Agendador de Tarefas.

## Lambda

Imagem de container (`Dockerfile`), entrada `lambda_function.handler`, evento `{"coleta": "veiculos"}` ou `{"coleta": "precos_rede"}`.
O segredo `PRIME_SECRET_ID` é um JSON com `PRIME_USER`, `PRIME_PASS`, `PRIME_CLIENTES` e (opcional) `PRIME_CLIENTE_PRECOS`.
No S3 a função usa a role. Infra: `infra/terraform/modules/rpa-prime-lambda` (usada em `envs/dev`).

1. `terraform apply` sem `rpa_prime_image_uri`: cria ECR e segredo vazio.
2. Preencher o segredo à mão (console ou `aws secretsmanager put-secret-value`) e enviar a imagem:
   ```
   docker build --platform linux/amd64 --provenance=false -t rpa-prime apps/rpa-prime
   aws ecr get-login-password | docker login --username AWS --password-stdin <registry>
   docker tag rpa-prime:latest <ecr_repository_url>:latest && docker push <ecr_repository_url>:latest
   ```
3. `terraform apply -var rpa_prime_image_uri=<ecr_repository_url>:latest`: cria função e agendamentos.
4. Testar: invocar a função com `{"coleta": "veiculos", "clientes": ["<codigo>"]}`.
