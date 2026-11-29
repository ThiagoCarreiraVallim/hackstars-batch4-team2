# Agente de WhatsApp da frota

Condutores e gestores mandam mensagem no WhatsApp; a **Evolution API v2** entrega o evento ao
webhook deste serviço (FastAPI), o agente (`agent/agente`, LangGraph + OpenRouter)
consulta ou capta dados da frota e a resposta volta pelo mesmo número.

```
WhatsApp ──► Evolution API ──webhook messages.upsert──► POST /webhook/evolution
                 ▲                                          │ 200 na hora
                 │                                          ▼ (background)
                 └──── sendText ◄── responder(msg) ◄── mídia em base64 ◄── "digitando"
```

| Módulo                      | O quê                                                            |
| --------------------------- | ---------------------------------------------------------------- |
| `whatsapp/evolution.py`     | cliente httpx da Evolution (texto, presença, mídia, webhook, QR) |
| `whatsapp/webhook.py`       | `messages.upsert` → `MensagemRecebida`; filtros e allowlist      |
| `whatsapp/processamento.py` | fluxo em background, dedupe com TTL, quebra em partes de 3500    |
| `app.py`                    | FastAPI: `POST /webhook/evolution`, `GET /saude`                 |
| `lembretes.py`              | `POST /lembretes/checklist`: lembrete do checklist semanal       |
| `contrato.py`               | contrato entre a integração e o agente (não mude os campos)      |

## Rodar local com uv

```bash
cd apps/agent
cp .env.example .env          # preencha as chaves (nunca versione o .env)
uv sync
uv run uvicorn agent.app:app --reload --port 8000
```

Sem Evolution no ar dá para testar o webhook com o simulador (a resposta falha no envio e
aparece só no log):

```bash
uv run python scripts/simular_mensagem.py "qual o km do caminhao ABC1D23?"
```

## Rodar com Docker (Evolution + agente)

```bash
cd apps/agent
cp .env.example .env          # EVOLUTION_API_KEY é obrigatória (invente uma longa)
docker compose up -d --build
docker compose exec agente python scripts/configurar_evolution.py
```

Sobe a Evolution `v2.3.8` em `http://localhost:8080` (manager em `/manager`), o Postgres e o
Redis dela (só na rede interna) e o agente em `http://localhost:8000`. As portas no host não
conflitam com `infra/docker-compose.yml`.

## Parear o WhatsApp

`scripts/configurar_evolution.py` cria a instância `EVOLUTION_INSTANCE`, mostra como conectar
e configura o webhook:

- QR: salvo em `qrcode.png` (ou o texto do QR). No celular: WhatsApp › Aparelhos conectados ›
  Conectar um aparelho. Também dá para ler o QR no manager (`/manager`).
- Código: `--numero 5566999990000` devolve um código de pareamento para "Conectar com número".
- Webhook: `http://agente:8000/webhook/evolution` (mude com `--webhook-url`, por exemplo
  `http://host.docker.internal:8000/webhook/evolution` se o agente roda fora do Docker), evento
  `MESSAGES_UPSERT`, `byEvents=false`, `base64=false` e o header `x-webhook-token` quando
  `WEBHOOK_TOKEN` está definido.

Use um chip de teste: a Evolution usa o WhatsApp Web (Baileys), não a API oficial da Meta.

## Variáveis (`.env`)

| Variável                                                 | Uso                                                                |
| -------------------------------------------------------- | ------------------------------------------------------------------ |
| `EVOLUTION_API_URL`                                      | URL da Evolution (no compose o agente usa `http://evolution:8080`) |
| `EVOLUTION_API_KEY`                                      | chave global da Evolution (header `apikey`)                        |
| `EVOLUTION_INSTANCE`                                     | nome da instância (padrão `frota`)                                 |
| `WEBHOOK_TOKEN`                                          | se definido, o webhook exige `x-webhook-token` ou `?token=`        |
| `LEMBRETE_TOKEN`                                         | segredo do `POST /lembretes/checklist`; vazio = endpoint desligado |
| `NOTIFICACAO_TOKEN`                                      | segredo do `POST /notificacoes` (C1); vazio = endpoint desligado   |
| `CHAT_TOKEN`                                             | segredo do chat web (`POST /chat`, #105); vazio = desligado        |
| `AGENTE_AMBIENTE`                                        | `teste` (padrão): só responde aos números de teste; `producao`     |
| `NUMEROS_PERMITIDOS`                                     | números de teste extras; em `producao`, allowlist opcional         |
| `MOCK_TELEFONES`                                         | `telefone=pessoa_id`: seu número real fala como pessoa do mock     |
| `OPENROUTER_*`, `BACKEND_*`                              | usados pelo agente                                                 |
| `CHECKPOINT_DB_URL`                                      | Postgres da memória da conversa; vazio = só em memória             |
| `EVOLUTION_PORT`, `AGENTE_PORT`, `EVOLUTION_DB_PASSWORD` | só no `docker-compose.yml`                                         |
| `AGENTE_DB_PASSWORD`                                     | senha do `agente-db` no `docker-compose.yml`                       |
| `ABASTECIMENTO_JANELA`                                   | horário liberado do Prime (padrão `05:00-21:00`, Cuiabá)           |
| `SETOR_FROTA_CONTATO`, `SETOR_FROTA_HORARIO`             | contato e turnos do setor de frotas (seg a sex)                    |
| `ATENDIMENTO_INATIVIDADE_H`                              | horas sem mensagem até a próxima conversa abrir outra OS (6)       |
| `PRIME_EMPRESAS`, `PRIME_CHAVE_<codigo>`                 | empresas e chaves da coleta do Prime (seção abaixo)                |
| `PRIME_DATA_INICIO`, `PRIME_SOBREPOSICAO_DIAS`           | início da 1ª coleta e dias recoletados a cada rodada (7)           |
| `PRIME_COLETA_INTERVALO_H`, `PRIME_PAUSA_S`              | intervalo do `--loop` (6 h) e pausa entre pedidos à API (3 s)      |
| `PRIME_DADOS_DIR`                                        | pasta do `prime.sqlite` e dos CSVs (`/app/dados` no compose)       |

## Coleta de dados do Prime

`scripts/coletar_prime.py` (lógica em `agent/prime/coleta.py`) baixa da API Prime
(`ws.sisatec.com.br`) os **abastecimentos**, **veículos** e **condutores** de cada empresa
cliente e guarda tudo, separado por empresa, em `PRIME_DADOS_DIR`:

```
dados/
  prime.sqlite                      # tabelas abastecimentos, veiculos, condutores, coletas
  1001 - Empresa A/abastecimentos.csv, veiculos.csv, condutores.csv   (separador ';')
  1002 - Empresa B/...
```

**Só o que é novo.** A 1ª coleta de uma empresa vai de `PRIME_DATA_INICIO` até hoje, mês a mês.
As seguintes pedem à API só o período desde a última coleta, menos `PRIME_SOBREPOSICAO_DIAS`
(abastecimento que mudou de status depois, por exemplo de `OK` para `BLOQUEADA`). Tudo é
gravado pelo código do Prime: o que já existe e não mudou é ignorado, o que mudou é
atualizado, nada duplica. Se a API falhar no meio, o que já veio fica gravado e a próxima
rodada continua dali. A tabela `coletas` registra cada rodada (período, novos, alterados,
erro). Veículos e condutores vêm inteiros a cada rodada (a API não filtra por data).

**Chaves.** Cada empresa tem a sua `@key`: no sistema Prime, entre com o código da empresa e
abra o menu **INTEGRAÇÕES** (linha `@key`). Em produção, o `.env` do servidor (nunca
versionado) leva os **códigos, nomes e chaves reais** das empresas; no repositório só há o
exemplo fictício abaixo, que o coletor recusa (sai com erro no log) para nunca rodar com ele:

```bash
PRIME_EMPRESAS=1001=Empresa A,1002=Empresa B   # troque pelos reais: <codigo>=<nome>,...
PRIME_CHAVE_1001=...
PRIME_CHAVE_1002=...
```

Com `PRIME_EMPRESAS` vazio (o padrão do `.env.example`) o coletor não coleta nada e avisa
no log.

**Empresa nova:** acrescente `codigo=Nome` em `PRIME_EMPRESAS` e a linha
`PRIME_CHAVE_<codigo>=` com a chave, e recrie o serviço (`docker compose up -d coletor-prime`).
A 1ª coleta dela começa em `PRIME_DATA_INICIO`; as outras empresas seguem incrementais.
Empresa listada sem chave é pulada com um aviso no log.

**No Docker** o serviço `coletor-prime` (mesma imagem do agente) roda a coleta ao subir e
depois a cada `PRIME_COLETA_INTERVALO_H` horas; os dados ficam no volume `prime-dados`.

```bash
docker compose up -d --build coletor-prime
docker compose logs -f coletor-prime                                   # acompanha
docker compose exec coletor-prime python scripts/coletar_prime.py      # rodada agora
docker compose exec coletor-prime python scripts/coletar_prime.py --empresas 1001
docker compose exec coletor-prime python scripts/coletar_prime.py --desde 2025-01-01  # recoleta
docker compose cp coletor-prime:/app/dados ./dados-prime               # copia para o host
```

Fora do Docker: `uv run python scripts/coletar_prime.py` (lê o `.env` desta pasta e grava em
`dados/`, ignorada pelo git).

- A API limita a frequência: o coletor espera `PRIME_PAUSA_S` entre pedidos e, ao receber
  "Limite de requisições atingido", aguarda de 30 s a 5 min e tenta de novo. A 1ª coleta de
  dois anos leva de 20 a 40 min por empresa; as seguintes, poucos minutos.
- Inclui abastecimentos ativos e bloqueados (`status`), postos internos e externos e todos os
  tipos de serviço. Não inclui as consultas "fora da rede" e de empenhos.
- **LGPD:** condutores e abastecimentos trazem nome, CPF e CNH reais. Os dados ficam só no
  volume; não copie para o repositório, prints ou a demo. O log mostra só empresa e
  contagens; a chave (que vai na URL da API) nunca é logada.

## Como o agente atende

Fala como uma pessoa do suporte de frota: resposta curta, solução primeiro, uma pergunta por
vez, em até 3 balões com "digitando..." proporcional ao tamanho. Se perguntarem, não nega
que é o atendimento automático. Prompt em `agent/core/prompt.py`.

- **OS silenciosa:** a 1ª mensagem da conversa abre uma OS (`abrir_atendimento`, código
  `OS-AAAAMMDD-NNNN` no mock). O agente classifica e resolve a OS com
  `atualizar_atendimento` sem comentar; o código só é dito se a pessoa pedir o protocolo.
  Sem mensagem por `ATENDIMENTO_INATIVIDADE_H`, a próxima conversa abre outra OS.
- **Bloqueio no posto:** `diagnosticar_bloqueio` lê a última recusa do Prime (código e
  texto da maquininha vêm da API), recalcula as 6 regras de `agent/core/regras.py` e diz o
  número que travou, o que fazer, quando libera sozinho e quantos litros passam na média.
- **Antes de abastecer:** `checar_antes_de_abastecer` confere horário, intervalo de 2 h,
  3 por dia, tanque, km e média.
- **Cota, postos e regras** (`agent/core/tools_abastecimento.py`): `minha_cota` traz o saldo
  do cartão do veículo no Prime (campo `prime` de `GET /veiculos/placa/{placa}`) e a cota
  pessoal de litros de quem fala (`GET /pessoas/{id}/cota-combustivel?mes=AAAA-MM`; nunca a
  de outra pessoa). `postos_recomendados` busca `GET /postos?produto=&cidade=&limite=10` e
  manda os 3 mais baratos com rota do Google Maps (diesel compara S10 e comum; flex escolhe
  etanol até 70 % da gasolina; cidade = argumento, filial ou último abastecimento em 60 dias).
  `regras_abastecimento` lê `GET /regras-abastecimento/vigente?veiculo_id=` e, sem regra
  (404), usa os `Parametros` do agente.
- **Só o setor resolve:** `encaminhar_setor_frota` marca a OS como encaminhada (prioridade
  alta) com placa, posto e mensagem, e diz se o setor está no horário.
- **Checklist semanal (Parte A):** pede 5 fotos uma a uma (frente, laterais, traseira,
  painel), confere cada uma, anota só os itens com problema e grava com confirmação. No prazo
  (sexta 17h, Cuiabá) libera na hora; fora do prazo fica em aprovação e libera sozinho em até
  10 min. O status vem do C2 (`GET /checklists/semana`); no mock, de
  `agent/core/checklist_semanal.py` (cópia da regra do `packages/domain`).
- **Modo gestor (gestor de filial, gestão de frota e diretoria):** `resumo_gestao` (entregues
  X de N, vencendo, bloqueados, em aprovação, chamados atrasados e gasto do mês),
  `checklists_bloqueados`, `chamados_atrasados` e `aprovar_checklists` (prévia + "sim"; a
  diretoria não aprova). Escopo na tool: gestor de filial vê a filial e, se tiver
  departamentos, só os deles. Rotas novas assumidas (ver `agent/backend/http.py`):
  `GET /checklists/semana`, `POST /checklists/{id}/aprovar` (com `pessoa_id`, `origem` e
  `Idempotency-Key`; `409` = já aprovado) e `GET /indicadores/gastos?agrupar=categoria`
  (C3; `404` ou erro = "Gasto do mês: indisponível no momento.").
- **Peguei/devolvi (Parte B):** `registrar_utilizacao` com km, nível do tanque, itinerário,
  finalidade e passageiros.
- **Chamado (dano, defeito, manutenção):** a foto é obrigatória. O agente pede a foto logo no
  começo e `abrir_chamado` só monta a prévia com a última imagem da conversa (mensagem de
  imagem ou documento `image/*`; áudio, vídeo, figurinha e localização não valem). Sem foto,
  o chamado não é aberto; se a pessoa não consegue mandar e há risco (acidente, pessoa
  ferida, veículo parado na estrada), o agente passa `SETOR_FROTA_CONTATO`. A API recusa com
  `400` chamado de origem `whatsapp` sem foto.

As 6 regras (padrão do cliente, `docs/CONHECIMENTO-CLIENTE.md`): média km/l por combustível
(etanol 6–12, gasolina 9–13, diesel 5–13), tanque do cadastro (Uno 48, Polo 52, Strada 58,
Oroch 45 L se o cadastro não trouxer), 05:00–21:00, 120 min entre abastecimentos, km não pode
ser menor que o anterior e no máximo 3 por dia. Quando a F14 existir no `packages/domain`,
as duas implementações precisam bater.

## Grafo analítico (gestor de departamento, gestor de frota e diretoria, #101 e #127)

Quem não é condutor (ou um gestor no "modo gestor") e já respondeu SIM ao termo da #100 é
atendido pelo grafo de `agent/analitico/`, com `BACKEND_MODO=api`:

```
START → hidratar → [planejar] → agente ⇄ ferramentas
          agente ├─ ferramenta falhou ──→ refletir → agente   (máx. 2 dicas)
                 ├─ passou de 8 voltas ─→ orcamento → agente (resumo parcial) | fechar
                 ├─ sem ferramenta ────→ validar → agente (1 vez) | fechar → END
                 └─ escrita pedida ────→ portao (interrupt sim/não) → ferramentas | agente
```

- A cada mensagem o agente pede `POST /auth/token-delegado` (token de 15 min, guardado só
  na memória do processo) e chama o `/mcp` (`tools/list`, `tools/call`) com ele. A API
  aplica papel, escopo e filial/setores (C4). O token não entra no estado nem no checkpoint.
- O modelo lê só o texto curto de cada ferramenta; o artefato (`structuredContent`) fica no
  estado e o canal WhatsApp (`analitico/whatsapp.py`) o desenha abaixo da resposta: `metric`
  em uma linha, `bars` top 5, `series` últimos 5 pontos, `report` e `list` até 10 linhas,
  tudo em até 900 caracteres.
- `validar` confere se toda quantia (R$) e todo percentual da resposta existe num artefato
  ou no texto de uma ferramenta do turno; senão o modelo refaz uma vez.
- `aprovar_checklists` (só gestor de filial e gestão de frota) para no `portao`; "sim"
  executa a chamada guardada pela rota `POST /checklists/{id}/aprovar` com o token delegado.
  "não" recusa; outra mensagem recusa e vira pergunta nova.
- Quem é condutor e gestor troca com **modo gestor** / **modo condutor** (`core/roteamento.py`).
  Gestor de filial, gestão de frota e diretoria com cadastro de condutor começam no modo
  gestor; o condutor começa no modo condutor. A escolha fica na memória do processo.
- `AGENTE_PLANEJADOR=1` liga o planejador (2 a 5 passos, uma chamada a mais ao modelo).
- Thread no checkpointer: `analitico:whatsapp:<usuario_id>`.
- Resumos agendados (#104): **assinar resumo semanal** (ou mensal, ou diário), **parar
  resumos** e **meus resumos** vão direto para `GET`/`PUT /agente/assinaturas` com o token
  delegado (sem o modelo; `analitico/assinaturas.py`). A API manda os resumos devidos em
  `POST /resumos` (abaixo).
- Avaliação (#103): `uv run python -m agent.eval.analitico --rapido` (CI, cassetes) ou
  `--completo` (OpenRouter). Casos, checks e como acrescentar um caso em
  [`eval/analitico/README.md`](eval/analitico/README.md).

## Chat web (#105)

O mesmo grafo atende o chat dentro do sistema, em SSE. O navegador nunca fala com o agente:
a API recebe `POST /assistente/chat` com o Bearer do Logto, troca por um token delegado da
pessoa e chama `POST /chat` daqui (`agent/chat_web.py`), repassando o stream.

- Credenciais: `x-chat-token` = `CHAT_TOKEN` (é a API chamando) e `Authorization: Bearer
<token delegado>`. O agente descobre quem é pelo `GET /me` da API com esse token; o dono
  da conversa nunca vem do corpo.
- Corpo: `{ "conversa_id": "<uuid>", "mensagem": "..." }` ou
  `{ "conversa_id": "<uuid>", "retomada": { "aprovado": true } }` (botão da confirmação).
  Mensagem com uma confirmação pendente vale como sim/não por texto, como no WhatsApp.
- Eventos: `start`, `messages`, `updates` (com `__interrupt__` na confirmação), `plan`,
  `artifact`, `validation`, `messages/complete`, `error` e `done` (sempre o último). O
  contrato está em `agent/analitico/eventos.py` e, em TypeScript, em
  `packages/domain/src/assistente.ts`. O teste `tests/test_analitico_eventos.py` grava um
  turno de exemplo em `packages/domain/src/__fixtures__/chat-sse.txt` (`ATUALIZAR_CONTRATO=1`
  regrava) e o teste do domain valida cada quadro.
- Erro antes do stream sai com status: `401` credencial, `409` retomada sem confirmação
  pendente, `422` corpo, `502` API fora, `503` desligado ou sem `BACKEND_MODO=api`.
- Thread `analitico:web:<usuario_id>:<conversa_id>`, no mesmo checkpointer do WhatsApp: a
  conversa fria (outro processo, outro dia) continua do Postgres. `GET /chat/conversas/{id}`
  devolve as falas, os artefatos de cada resposta e a confirmação pendente.
- Cancelamento: o cliente que fecha o stream cancela o run na hora (`StreamCancelavel`
  escuta o `http.disconnect`), inclusive no meio de uma consulta ao `/mcp`.

## Memória da conversa (Postgres)

O agente guarda o histórico de cada número (`thread_id` = telefone), o registro que espera
o "sim" da pessoa e a OS ativa num checkpointer do LangGraph (`AsyncPostgresSaver`). Com
`CHECKPOINT_DB_URL` preenchida, isso fica no Postgres e sobrevive a reinícios; as tabelas
`checkpoint*` são criadas sozinhas na primeira conexão. No `docker compose` desta pasta o
serviço `agente-db` já vem ligado. Sem a variável, tudo fica em memória (bom para testes).

Use um banco só para isso (não o do app em `infra/`). No Windows, o psycopg assíncrono
precisa do `SelectorEventLoop`: a CLI já ajusta; para o webhook, prefira o Docker.

## Endpoints

- `POST /webhook/evolution` (e `/webhook/evolution/{evento}` para `byEvents=true`): responde
  `{"aceitas": n, "ignoradas": m}` na hora e processa em background. `401` com token errado.
- `GET /saude`: `{"status": "ok"}`.
- `POST /lembretes/checklist` (`agent/lembretes.py`): cobra o checklist semanal. Quem chama é o
  comando diário da API (`pnpm lembretes:checklist`). Exige o header `x-lembrete-token` igual a
  `LEMBRETE_TOKEN` (`503` sem a variável, `401` com token errado, `422` com corpo inválido).

  ```json
  {
    "semana_inicio": "2026-11-23",
    "condutores": [{ "telefone": "5566999990001", "placa": "RQX1A23", "ultimo_checklist_em": null }]
  }
  ```

  Responde `202 {"aceitos": n, "ignorados": m}` e processa em background: a LLM redige o texto
  (sem tools; texto fixo se ela falhar), o texto vai pelo WhatsApp e entra no histórico do
  número, para o agente saber do que se trata quando a pessoa responder. Ignora número fora
  da allowlist e número que já recebeu lembrete no dia (dedupe em memória: some no restart).

- `POST /notificacoes` (`agent/notificacoes.py`, contrato C1): avisos ativos que a API manda
  (checklist semanal, chamado, empréstimo, foto do checklist reprovada). Exige o header
  `x-notificacao-token` igual a `NOTIFICACAO_TOKEN` (`503` sem a variável, `401` com token
  errado, `422` com corpo inválido).

  ```json
  {
    "itens": [
      {
        "id_evento": "checklist_bloqueio:<veiculo>:<prazo>:<pessoa>",
        "tipo": "checklist_bloqueio",
        "pessoa_id": "<uuid>",
        "telefone": "+5566999990001",
        "dados": { "placa": "RQX1A23", "prazo": "2025-12-05T21:00:00.000Z" }
      }
    ]
  }
  ```

  | `tipo`                                                                                     | `dados`                                                |
  | ------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
  | `checklist_lembrete`, `checklist_bloqueio`, `checklist_em_aprovacao`, `checklist_liberado` | `placa`, `prazo` (ISO com fuso), `aprovacao_ate?`      |
  | `chamado_atualizado`                                                                       | `protocolo`, `status`, `responsavel?`                  |
  | `emprestimo_atualizado`                                                                    | `codigo`, `situacao`, `placa`                          |
  | `checklist_foto_reprovada`                                                                 | `placa`, `checklist_id`, `posicoes` (1 a 7), `motivo?` |
  | `checklist_recusado`                                                                       | `placa`, `checklist_id`, `motivo` (5 a 500)            |

  Responde `200 {"aceitos": n, "ignorados": m}` e envia em background, com texto fixo por
  tipo (`agent/notificacoes_texto.py`, sem LLM; variante de condutor e de gestor). Ignora
  número fora da allowlist e `id_evento` repetido (no lote ou já enviado: tabela
  `notificacoes_enviadas` no Postgres do `CHECKPOINT_DB_URL`, só id, tipo e datas). No
  background, não envia se o telefone não for da `pessoa_id`, se o veículo não existir ou se
  a gestora de filial não cuidar do departamento do veículo; a foto reprovada não vai a
  gestor. Falha da Evolution libera o `id_evento` para a API reenviar. O aviso entra no
  histórico do número, para o agente entender a resposta ("aprovar", "checklist").

- `POST /resumos` (`agent/resumos.py`, #104): resumos agendados que o tick da API manda na
  hora marcada. Mesmo header e mesmo registro de idempotência do `/notificacoes`.

  ```json
  {
    "itens": [
      {
        "id_evento": "resumo:semanal_filial:<usuario_id>:2026-11-23",
        "tipo": "semanal_filial",
        "usuario_id": "<uuid>",
        "telefone": "+5566999990004",
        "periodo": { "de": "2026-11-16", "ate": "2026-11-22" },
        "anterior": { "de": "2026-11-09", "ate": "2026-11-15" }
      }
    ]
  }
  ```

  Tipos: `semanal_filial`, `mensal_diretoria`, `diario_bloqueios`. No background confere de
  novo a identidade e o consentimento (#100), roda o grafo analítico com a pergunta fixa do
  tipo (`analitico/resumos.py`) numa thread só do envio, só com leituras, e envia com
  cabeçalho e "parar resumos" no fim. O resumo entra na conversa da pessoa, para ela pedir
  detalhes. Falha antes do envio libera o `id_evento`. O PDF do fechamento mensal (#102) sai
  quando o catálogo tiver `gerar_relatorio`. Só com `BACKEND_MODO=api`.

## Regras do webhook

- Ignora `fromMe`, grupos (`@g.us`), status/broadcast, canais e eventos que não são
  `messages.upsert`. Trata texto, legenda de imagem/documento, áudio, vídeo, figurinha (só
  avisa o agente, não baixa) e localização.
- Endereçamento `@lid`: usa `remoteJidAlt`/`senderPn`; sem eles a mensagem é ignorada.
- Números: com `AGENTE_AMBIENTE=teste` (padrão) só os números de teste recebem resposta
  (`NUMEROS_PERMITIDOS` + `MOCK_TELEFONES` + telefones fictícios do mock); os outros são
  ignorados em silêncio. Em `producao` responde a todos. Aceita com ou sem o nono dígito.
- Dedupe por `id_mensagem` (memória, TTL de 10 min).
- Erro na mídia, no agente ou no envio: loga só id, etapa e tipo do erro e manda uma desculpa.

## Testes

```bash
uv run ruff check . && uv run ruff format --check .
uv run pytest          # sem rede: respx para a Evolution, TestClient e responder falso
# testes da memória com Postgres real (o CI sobe um Postgres de serviço):
CHECKPOINT_DB_URL_TESTE=postgresql://agente:agente@localhost:5432/agente uv run pytest
```

## Limites e próximos passos

- Dedupe e fila em memória: com mais de uma réplica, troque por Redis.
- Mensagens com foto vão para o checkpoint com a imagem em base64; se o banco crescer demais,
  guarde só o hash e o link do S3.
- Sem retry no envio; a Evolution não reenvia o webhook se o agente estiver fora.
- Mensagem de voz: `whatsapp/transcricao.py` transcreve (OpenRouter, `OPENROUTER_MODELO_TRANSCRICAO`,
  OGG/Opus direto, sem ffmpeg) e o texto segue como se a pessoa tivesse digitado, nos dois
  grafos e no sim/não. Até 2 min / 5 MB; acima disso ou em falha, responde pedindo outro áudio
  ou texto. Transcrição de até 120 caracteres volta como "🎤 Entendi: …". O áudio não vai para
  disco, log nem checkpoint; o log leva só o tamanho da transcrição.
- Respostas só em texto (sem botões, listas ou envio de mídia).
- Fotos do checklist e do chamado ficam só na memória do processo até a confirmação (o
  registro pendente guarda só o hash); se o agente reiniciar no meio, ele pede as fotos de
  novo.
- Baileys pode ser bloqueado pelo WhatsApp: para produção, avaliar a API oficial (Cloud API).
