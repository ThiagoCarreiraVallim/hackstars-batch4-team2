# apps/api · API REST (NestJS 11)

Decisão e motivos: `docs/adr/0005-backend-nestjs.md`. Porta 4000, Swagger em `/docs`
(JSON em `/docs/json`), health em `GET /saude`.

- Comandos: `pnpm api:dev` (raiz), `pnpm --filter @frota/api test|typecheck|build`.
  Config validada com zod em `src/config/config.ts`; variável nova vai lá e no `.env.example`.
- **Módulo novo = copie `src/veiculos/`**: `x.schema.ts` (DTOs zod, partindo de
  `@frota/domain`), `x.repositorio.ts` (classe abstrata + implementação Drizzle),
  `x.service.ts` (regra de aplicação + auditoria), `x.controller.ts` (fino), `x.module.ts`;
  registre o módulo em `src/app.module.ts`. Teste cada arquivo (guarda do pre-commit).
- **Banco:** só Drizzle de `@frota/db` (injete `@Inject(DB) db: Db`). Mudou tabela: skill
  `schema-banco`. Erros do Postgres viram 409/400 no `PgErrosFilter`.
- **JSON em snake_case** na entrada e na saída (contrato do agente em
  `apps/agent/agent/backend/http.py`). Dentro do código tudo é camelCase: o `ZodPipe`
  converte a entrada e o `SnakeCaseInterceptor` converte a saída. Não converta à mão.
- **Validação (R7):** `@Body(new ZodPipe(schema))`, `@Query(new ZodPipe(schema))` e
  `@Param('id', new ZodPipe(z.uuid()))`; documente com `@ApiCorpoZod` / `@ApiConsultaZod`.
- **Auth:** toda rota exige `Authorization: Bearer` (access token do Logto ou
  `API_SERVICE_TOKEN` do agente/MCP); rota aberta só com `@Publico()`. Quem chamou:
  `@UsuarioAtual() usuario: Autenticado`. RBAC geral ainda é TODO no `AuthGuard`; rota que
  precisa de permissão usa `@ExigeEscopo('recurso:acao')` (checado com `can()` de
  `@frota/auth`; o token de serviço não tem escopos). `AUTH_DISABLED=1` (só fora de produção)
  aceita requisição sem token como `DESENVOLVIMENTO` (todos os escopos, ator `dev`).
- **Token delegado e `/mcp` (#99):** `POST /auth/token-delegado` (só o token de serviço,
  corpo `{ usuario_id }`) devolve um JWT de 15 min com papel, escopos, filial e setores da
  pessoa (`auth/token-delegado.ts`, HS256 com chave derivada do `API_SERVICE_TOKEN`, sem
  tabela). O `AuthGuard` aceita esse token em qualquer rota (`usuario.delegado = true`).
  `POST /mcp` é o catálogo de ferramentas analíticas só de leitura com artefatos tipados
  (`@frota/domain` › `artefatos.ts`); como acrescentar uma: `src/mcp/README.md`.
  `gerar_relatorio` (XLSX/PDF) e `gerar_grafico` (PNG) geram arquivo no storage em
  `relatorios/` com link de 15 min (#102, mesma página do README).
- **Auditoria (R4):** alteração relevante chama `AuditoriaService.registrar` com
  `atorId(usuario)` e `acao` no formato `entidade.verbo`, sem CPF/CNH em claro.
- **LGPD:** resposta com pessoa passa por `mascararDadosPessoais` (`src/comum/lgpd.ts`).
- **Idempotência:** gravação do agente manda `Idempotency-Key` = `id_mensagem`; as tabelas
  têm `id_mensagem` único. Se a chave já existe, devolva o registro existente (200).
- **DI:** classe injetada no construtor é import de valor (não `import type`): o SWC gera
  os metadados a partir dela.
- **Logto (Management API):** um cliente só, `src/auth/logto-management.ts` (token M2M em
  cache, erros do Logto viram 404/409/422/502/503). Serve ao JIT, ao `POST /auth/sincronizar`
  e à gestão de usuários.
- **Papéis (#126):** o access token não traz `roles`. O JIT lê os papéis pelo M2M no primeiro
  acesso e relê quando vencem (vazio: 5 min; com papel: 1 h; prazo de 3 s), e o webhook
  `PostSignIn` relê a cada login. Logto fora não apaga papel; mudança audita
  `usuario.papeis_alterados`. Correção dos vazios: `pnpm --filter @frota/api
usuarios:sincronizar-papeis` (dry-run; `--aplicar` grava), na imagem
  `node dist/usuarios-sincronizar-papeis.cli.js`.
- **Gestão de usuários** (`src/gestao-usuarios/`, rotas `/usuarios`, escopo `usuarios:gerir`):
  os usuários vivem no Logto; o repositório abstrato tem implementação sobre o
  `LogtoManagement` e um falso em `src/__fixtures__/gestao-usuarios.ts`. Auditoria
  `usuario.criado|atualizado|excluido` (nunca com senha); depois de criar ou alterar,
  `UsuariosService.sincronizarUm` atualiza a tabela `usuarios`. Sem M2M, `/usuarios` dá 503.
- Teste HTTP de um módulo só: `criarAppModulo(Modulo, [[Repositorio, dublê]])` em
  `src/__fixtures__/modulo.ts` (token `jwt:sub:papel:escopos`). Colunas `date` saem como
  `AAAA-MM-DD` (`dataIso`); subconsulta correlacionada sem join: nomes por extenso.
- **Checklist semanal (F04/C2)** (`src/checklists/semanal/`): prazo sexta 17h em Cuiabá, regra
  em `@frota/domain` (`situacaoChecklistSemanal`, calculada na leitura). `GET /checklists/semana`,
  `POST /checklists/:id/aprovar` (escopo `checklists:aprovar`, checado no service; token de
  serviço manda `pessoa_id`) e o tick `pnpm checklists:tick` (`src/checklist-semanal.cli.ts`,
  alias `pnpm lembretes:checklist`; ou `CHECKLIST_TICK_INTERVALO_S` na API): aprovação
  automática em 10 min, bloqueio/liberação do cartão (Prime ou só no banco, `eventos_cartao`),
  lembrete com menos de 24 h. Avisos C1 pelo `AgenteClient.enviarNotificacoes`
  (`AGENTE_URL`, `AGENTE_NOTIFICACAO_TOKEN`), deduplicados em `checklist_avisos`. Advisory lock:
  um tick por vez. Escopo C4 em `semanal/escopo.ts` (sessão e setores do gestor). `CHECKLIST_POLITICA_INICIO`
  evita bloquear a frota inteira na virada.
  `POST /checklists/:id/recusar` (`{ motivo }`, 5 a 500; `gestao_frota` em tudo, `gestor_filial`
  só no C4; os outros 403) invalida sem apagar: `prazo_situacao = 'recusado'` + `recusado_em|por`,
  `motivo_recusa` e `revisao = 'recusado'`. Recusado não conta como entrega, último checklist
  nem indicador; fora do prazo o cartão volta a bloquear na hora. Idempotente, auditoria
  `checklist.recusado` e aviso C1 `checklist_recusado` ao condutor (`recusa` na linha do C2).
- Testes: HTTP com `criarAppTeste()` (`src/__fixtures__/app.ts`, sem banco nem Logto).
  Postgres real só com `DATABASE_URL_TESTE` (banco migrado e com seed); sem ela, `skipped`.
- **Validação das fotos do checklist** (`src/checklists/ia/`, F03): a fila é a coluna
  `checklist_fotos.validacao_ia` (`pendente`); o `ValidacaoFotosWorker` (só com
  `VALIDACAO_IA_ATIVA=1`) reserva com `FOR UPDATE SKIP LOCKED`, chama o AWS Rekognition
  (`ClienteVisao`, `REKOGNITION_REGION`, credencial do S3) e grava `aprovada|alerta|recusada`.
  Limiares em `interpretar-analise.ts`. Testes nunca chamam a AWS (`__fixtures__/` do módulo).
  Foto reprovada: aviso C1 `checklist_foto_reprovada` (`AGENTE_NOTIFICACAO_TOKEN`) e
  `GET /checklists/:id/validacao`.
- **Pré-validação na captura** (#86, `src/checklists/ia/pre-validacao*.ts`):
  `POST /checklists/fotos/pre-validacao` (multipart `arquivo` + `foto_exigida_id` ou `posicao`,
  opcional `veiculo_id`; escopo `checklists:criar`, 30/min por usuário) roda as mesmas regras
  do worker sem gravar nada e devolve `aprovada|reprovada|indefinida` com `motivo`, `dicas` e
  `validacao_token` (HMAC derivado do `API_SERVICE_TOKEN`, 30 min). No envio (`POST /checklists`
  em `fotos[].validacao_token` ou `POST /checklists/:id/fotos`), token válido com o mesmo
  sha256 grava a validação sem o Rekognition; sem token, segue o worker. Reprovada e usada
  assim mesmo vira `alerta` (`usada_reprovada`).
- **Regras e checklist configurável (F14, #47):** escritas de `/regras-abastecimento` e
  `/tanques-modelo` exigem `veiculos:editar`; tanque por veículo em
  `GET|PUT /regras-abastecimento/tanques-veiculos` (auditoria `veiculo.tanque_alterado`). O modelo
  de checklist é versionado em `src/checklist-modelos/`: `GET /checklist-modelos/configuracao`
  (tudo, inclusive o desligado), `GET /checklist-modelos/:codigo/versoes` e
  `POST /checklist-modelos/:id/versoes` (versão base + 1 numa transação, 409 se a base mudou,
  auditoria `checklist_modelo.versionado` na mesma transação). "Abre chamado", categoria e
  resposta-problema ficam nas regras `abrir_chamado` do jsonb `checklist_modelos.regras` (o que
  `src/checklists` já lê). `GET /antes-depois/indicadores` (`painel:ler`) mede checklists em dia
  (status C2), chamados com responsável e no prazo (30 dias).
- **Identidade do agente (#100)** (`src/agente-identidade/`, só token de serviço; sessão = 403):
  `GET /agente/identidade?telefone=` (usuário por `usuarios.telefone`, condutor por
  `telefones_pessoa`, ligados por `usuarios.condutor_id`; suspenso não conta),
  `POST /agente/consentimento` (`usuarios.agente_consentimento_em`, auditado) e
  `POST /agente/perguntas` (`agente.pergunta`: tamanho e ferramentas, nunca o texto). O WhatsApp
  do agente de um usuário é o `primaryPhone` do Logto (`/usuarios`, único entre ativos, auditoria
  `usuario.telefone_alterado`). `GET /pessoas/:id/telefones`: E.164 só para o token de serviço;
  sessão com C4 e mascarado (`revelar` + `dados_pessoais:ler`, auditado). `POST`, `PATCH` e
  `DELETE` dos telefones: sessão precisa de `podeCadastrar` (403) e de C4 ou do próprio cadastro
  (404) e recebe o número mascarado; o token de serviço segue sem C4 e em E.164.
- **Assistente no chat web (#105)** (`src/assistente/`): `POST /assistente/chat` (SSE) troca a
  sessão do Logto por um token delegado da própria pessoa e repassa, sem mexer nos bytes, o
  `POST {AGENTE_URL}/chat` do agente (`AGENTE_CHAT_TOKEN` = `CHAT_TOKEN` do agente; vazio = 503).
  Contrato SSE em `@frota/domain` › `assistente.ts`. Só papéis de gestão (`PAPEIS_ASSISTENTE`),
  20 perguntas por 10 min (429); tudo que falha com status vem antes do primeiro byte, e o
  navegador que fecha o stream aborta o pedido ao agente (o run para). Tabela
  `assistente_conversas` (lista e título; as falas ficam no checkpointer do agente):
  `GET /assistente/conversas` e `GET /assistente/conversas/:id` (`@Res()`: artefatos em
  camelCase, como no stream). Auditoria `assistente_conversa.criada` e `assistente.pergunta`
  (tamanho, ferramentas e status; nunca o texto).
- **Resumos agendados (#104)** (`src/agente-assinaturas/`): `GET|PUT /agente/assinaturas` da
  própria pessoa (sessão ou token delegado; serviço = 403), tabela `agente_assinaturas`, regra
  de agenda e período em `@frota/domain` › `resumos-agendados.ts`. Tick no padrão do checklist
  (`RESUMOS_TICK_INTERVALO_S`, vazio = `CHECKLIST_TICK_INTERVALO_S`; `pnpm resumos:tick`):
  reserva com UPDATE condicional em `ultimo_envio_em` (idempotente por período) e chama
  `AgenteClient.enviarResumos` (`POST /resumos`, mesmo token do C1).
- **Dashboards (#107)** (`src/dashboards/`, tabelas `dashboards` e `dashboard_widgets`): o
  widget guarda a consulta (ferramenta do `/mcp` + argumentos), nunca o resultado; regras em
  `@frota/domain` › `dashboards.ts`. Só os papéis do assistente, pela sessão ou pelo token
  delegado (serviço = 403). CRUD em `/dashboards` e `/dashboards/:id/widgets` (só o dono edita;
  `compartilhado_com` = papéis que só veem), `POST /dashboards/fixar` (sem `dashboard_id`: o
  próprio mais recente ou um "Meu painel" novo) e `GET /dashboards/:id/dados` (`@Res()`, 20 por
  minuto): roda cada widget com `McpService.consultar` e a sessão de **quem vê** (C4 e LGPD dela,
  mesmo no compartilhado), com os filtros da tela (`empresa_id`, `filial_id`, `departamento_id`,
  `de`, `ate`) só onde a ferramenta aceita. O `kind` vem do catálogo; `file` e `opcoes_filtro`
  não viram widget (422). Auditoria `dashboard.*` e `dashboard_widget.*`. Tipo de gráfico (#134):
  coluna `visual` (texto com CHECK, `VISUAIS_GRAFICO`) gravada só em `bars`/`series` (no fixar,
  na criação e no `PATCH /dashboards/:id/widgets/:widgetId` com `{ visual }`, `null` = padrão;
  em outro formato, 422) e aplicada ao artefato em `dados` (`aplicarVisualAoArtefato`). A visão personalizada
  (#46, `visoes_salvas`) é uma tabela dinâmica, não uma consulta do `/mcp`: fica separada, e o
  ponto de integração é ela fixar um widget de `gastos_por_periodo`/`bloqueios_por_periodo` com
  o `agrupar` das linhas (`POST /dashboards/fixar`).
