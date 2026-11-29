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

## Preços da rede: páginas e cidades

O relatório pode vir paginado. `rpa_prime.py` detecta o modo (`modo_paginacao`) e junta tudo (`coletar_paginas`):

- `datatables`: pagina no navegador; lê todas as linhas de uma vez (`page.len(-1)`).
- `servidor`: clica em "próxima" até acabar, com pausa de 0,8–1,8 s entre páginas.
- `unica`: sem paginação.

Depois `precos_rede_parser.py` remove CNPJ repetido (fica a `DATA ATUALIZAÇÃO POSTO` mais recente) e grava **uma** tabela em `precos_rede.json`, com o bloco `coleta` (métricas). O log final mostra `modo`, `páginas`, `linhas`, `postos`, `duplicados`, `cidades` e `ufs`; abaixo de 150 postos sai o aviso "poucos postos: confira a paginação".

| Variável                   | Padrão | O que faz                                                   |
| -------------------------- | ------ | ----------------------------------------------------------- |
| `PRIME_PRECOS_UFS`         | `MT`   | UFs, separadas por vírgula                                  |
| `PRIME_PRECOS_CIDADES`     | vazio  | cidades, separadas por vírgula (vazio = `TODAS`)            |
| `PRIME_PRECOS_MAX_PAGINAS` | `200`  | teto de páginas por relatório; passou, avisa e grava o lido |

Com cidades, sai um relatório por UF × cidade, com 20–40 s entre eles. A Lambda tem no máximo 900 s: cada relatório leva cerca de 1 min com a pausa, então caberiam em torno de 10 por execução (estimativa; confirme medindo). Cidade que não existe no `<select>` gera aviso e segue.

Validar o site real (os seletores de paginação não foram testados contra ele): `HEADLESS=0 S3_UPLOAD=0 python rpa_prime.py` e conferir só a linha `Preços da rede: ...` do log.

Testes: `pip install -r requirements-dev.txt && pytest` (cobertura mínima de 80 % no parser).
