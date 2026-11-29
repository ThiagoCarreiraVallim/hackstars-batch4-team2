# apps/api · API REST (NestJS 11)

API da frota em NestJS + Drizzle ([ADR 0005](../../docs/adr/0005-backend-nestjs.md)). JSON em
snake_case, Swagger em `/docs`. Convenções para quem mexe no código: [CLAUDE.md](./CLAUDE.md).

## Rodar

Na raiz do repositório, depois de `pnpm install`:

```bash
pnpm infra:up                      # Postgres e Logto
cp apps/api/.env.example apps/api/.env   # preencha API_SERVICE_TOKEN (e o M2M, se tiver)
pnpm db:migrate && pnpm db:seed
pnpm api:dev                       # http://localhost:4000 (reinicia ao salvar)
```

Confira: `curl http://localhost:4000/saude`. A documentação interativa fica em
<http://localhost:4000/docs>. `pnpm dev` na raiz sobe a API junto com o web.

## Usando com o web

Em `apps/web/.env.local`, `API_URL=http://localhost:4000` (o servidor do Next chama a API; o
token nunca vai ao navegador).

- **Logado no Logto de verdade:** o web envia o access token do usuário. `/usuarios` exige o
  escopo `usuarios:gerir` (nível Gestor de frota, `gestao_frota`).
- **Sessão simulada do web (sem Logto):** não há token. Ligue `AUTH_DISABLED=1` na API (só
  vale fora de produção).

## Gestão de usuários (`/usuarios`)

Os usuários vivem no Logto; a API usa a Management API pelo app M2M `bootstrap-frota`
(`LOGTO_M2M_APP_ID`/`LOGTO_M2M_APP_SECRET`, os mesmos de `infra/.env`; criação em
[infra/logto/README.md](../../infra/logto/README.md), passo 1).

| Rota                                       | O que faz                                                       |
| ------------------------------------------ | --------------------------------------------------------------- |
| `GET /usuarios?busca=&pagina=&por_pagina=` | Lista usuários do Logto com os papéis (`{ itens, total }`).     |
| `POST /usuarios`                           | Cria usuário (`username`, `nome`, `senha`, `papeis`, `email?`). |
| `GET /usuarios/:id`                        | Detalhe (id do Logto).                                          |
| `PATCH /usuarios/:id`                      | Altera nome, e-mail, senha, suspensão ou papéis.                |
| `DELETE /usuarios/:id`                     | Exclui do Logto (204).                                          |

Ninguém suspende, exclui ou tira de si mesmo o acesso à gestão de usuários (409). Toda
alteração vai para o `audit_log` (`usuario.criado|atualizado|excluido`, nunca com senha).

Exemplo, com `AUTH_DISABLED=1`:

```bash
curl -X POST http://localhost:4000/usuarios -H 'content-type: application/json' \
  -d '{"username":"maria","nome":"Maria","senha":"senha-forte-1","papeis":["gestao_frota"]}'
```

## Checklist semanal (F04/C2): prazo sexta 17h

```bash
pnpm checklists:tick         # na raiz (alias antigo: pnpm lembretes:checklist)
```

O checklist semanal vence **sexta às 17h (America/Cuiaba)**. A regra fica em `@frota/domain`
(`situacaoChecklistSemanal`) e o status é calculado na leitura, então fica certo mesmo com o
job parado.

- `POST /checklists`: no prazo grava `prazo_situacao = no_prazo` e libera o cartão travado por
  checklist. Com o veículo já bloqueado, grava `em_aprovacao` com `aprovacao_ate = agora + 10
min`, sem liberar, e avisa usuários e gestores (C1 `checklist_em_aprovacao`).
- `GET /checklists/semana?filial_id=&departamento=&veiculo_id=`: um item por veículo
  (bloqueado, em aprovação, vence em 24 h, pendente, entregue). Condutor sem `checklists:ler`
  vê só os veículos que usa.
- `POST /checklists/:id/aprovar`: gestor de filial (da filial do veículo) ou gestão de frota,
  com `checklists:aprovar`. Pelo token de serviço, `pessoa_id` é obrigatório.
- **Tick** (`src/checklist-semanal.cli.ts`, fora do NestJS, a cada minuto): aprovação automática
  depois de 10 min, bloqueio do cartão sem entrega (`[checklist] ...`), liberação de quem ficou
  em dia e lembrete com menos de 24 h. Uma execução por vez (`pg_try_advisory_lock`). Também
  pode rodar dentro da API com `CHECKLIST_TICK_INTERVALO_S` (padrão 0 = desligado).
- **Cartão:** sem `PRIME_API_URL`, o bloqueio e a liberação acontecem só no banco (Prime mock),
  sempre com linha em `eventos_cartao`. Bloqueio de outro motivo nunca é tocado.
- **Avisos (C1):** `POST {AGENTE_URL}/notificacoes` com `AGENTE_NOTIFICACAO_TOKEN` (mesmo valor
  de `NOTIFICACAO_TOKEN` no agente). Sem o token, os avisos são pulados. `checklist_avisos`
  guarda o `id_evento` de cada aviso: rodar o tick de novo não repete.
- **Virada:** `CHECKLIST_POLITICA_INICIO=AAAA-MM-DD` faz os prazos anteriores não bloquearem.
- **Agendamento:** crontab `* * * * * cd /app && pnpm checklists:tick` ou uma regra do
  EventBridge. Seed simulado: `packages/db/src/seed-checklist-semanal.ts` (placas `CKS...`, um
  veículo em cada status).

### Resumos agendados por WhatsApp (#104)

- `GET` e `PUT /agente/assinaturas`: a própria pessoa (sessão do web ou token delegado do
  agente) liga e desliga `semanal_filial`, `mensal_diretoria` e `diario_bloqueios`
  (`agente_assinaturas`). Quem pode assinar cada tipo: `PAPEIS_RESUMO` em `@frota/domain`.
  Auditoria `agente_assinatura.alterada` com o canal (`web` ou `whatsapp`).
- **Tick** (`ResumosAgendadosService`, `RESUMOS_TICK_INTERVALO_S`; vazio = o do checklist; ou
  `pnpm resumos:tick`): na hora marcada (Cuiabá, janela de 3 h) reserva o envio com um UPDATE
  condicional em `ultimo_envio_em` e manda `POST {AGENTE_URL}/resumos` com o token do C1. Só
  vai para quem tem consentimento (#100), telefone e o papel do tipo. Falha do agente desfaz a
  reserva; o agente também ignora `id_evento` repetido.

## Problemas comuns

- **A API não sobe:** alguma variável do `.env` falta ou é inválida; a mensagem diz qual.
- **503 em `/usuarios`:** faltam `LOGTO_M2M_APP_ID`/`LOGTO_M2M_APP_SECRET`, ou um papel não
  existe no Logto (rode `pnpm logto:bootstrap`).
- **502 em `/usuarios`:** Logto fora do ar (`pnpm infra:up`) ou credenciais M2M erradas.
- **401 vindo do web:** a API não recebeu token. Entre pelo Logto ou ligue `AUTH_DISABLED=1`.
- **403 em `/usuarios`:** o perfil não tem `usuarios:gerir`. Depois de mudar papéis no Logto,
  saia e entre de novo.
