# Arquitetura

Visão do produto em [PLANNING.md §8](PLANNING.md#8-arquitetura). Aqui: como o código está
organizado.

## Pacotes

```
apps/web ──────────────┬──► @frota/ui
  (Next.js, Logto)     └──► @frota/auth ──► jose

[backend: ADR 0002] ───┬──► @frota/integrations ──► @frota/domain ──► zod
                       ├──► @frota/db ────────────► drizzle-orm, postgres
                       └──► @frota/auth
```

- `domain` não importa nada do projeto: regras puras, fáceis de testar.
- `integrations` adapta o mundo externo (Prime, CSV) ao domínio e valida tudo com zod (R7).
- `db` não importa `domain` no schema (o drizzle-kit carrega o schema isolado); um teste
  garante que os enums dos dois batem.
- `auth` não depende de Next: serve para o app web e para qualquer backend.

## Fluxo F04 · checklist vencido → bloqueio no Prime

```
rotina periódica ──► sincronizarBloqueioPorChecklist (integrations)
                       ├─ PrimeClient.consultarBloqueio(placa)
                       ├─ decidirBloqueioAbastecimento (domain) ── bloquear | liberar | nenhuma
                       └─ PrimeClient.bloquear/liberarAbastecimento
```

Bloqueios feitos pela regra levam o prefixo `[checklist]` no motivo; bloqueio manual nunca é
liberado automaticamente.

## Fluxo F02 · importação CSV sem API

```
arquivo CSV ──► importarTelemetriaCsv(conteudo, 'mobi7' | 'sigasul')
                  ├─ MAPEAMENTOS[fornecedor]: delimitador, formato numérico, colunas
                  └─ { validos, erros: [{ linha, mensagens }] } ──► prévia na tela ──► grava
```

Novo rastreador = novo item em `MAPEAMENTOS`.

## Dados

- Postgres da aplicação: tabelas em `packages/db/src/schema.ts`, colunas em snake_case.
- `audit_log` append-only: triggers bloqueiam UPDATE/DELETE/TRUNCATE (migração 0001).
- Evidências no bucket S3 de dev; o banco guarda chave do objeto + SHA-256 (R5). Bucket, IAM
  e RDS da nuvem: `infra/terraform` (ADR 0004).
- Seed: 20 filiais, 130 veículos, ~120 condutores, contratos; tudo `simulado = true`.

## Infra local (`infra/docker-compose.yml`)

| Serviço      | Porta      | Uso                                |
| ------------ | ---------- | ---------------------------------- |
| `postgres`   | 5432       | banco da aplicação                 |
| `logto`      | 3001, 3002 | OIDC e console de administração    |
| `logto-db`   | (interna)  | banco do Logto                     |
| `prime-mock` | 4010       | mock da API Prime (mesmo contrato) |
