# `/mcp`: ferramentas analíticas do agente (#99)

Servidor MCP só de leitura. O agente de IA (WhatsApp agora, chat web depois) chama as
ferramentas com a identidade de quem pergunta e recebe dois pedaços em cada resposta:

- `content`: um texto curto (até 600 caracteres) para o modelo;
- `structuredContent`: o **artefato tipado** que o canal desenha. O número vai inteiro aqui,
  sem passar pelo modelo.

## Como o agente chama

1. `POST /auth/token-delegado` com o `API_SERVICE_TOKEN` e `{ "usuario_id": "<id em usuarios>" }`.
   A resposta traz `token` (JWT HS256 de 15 min, chave derivada do `API_SERVICE_TOKEN`) com o
   papel, os escopos do papel, a filial e os setores (C4) da pessoa. Auditoria
   `agente.token_delegado`.
2. `POST /mcp` com `Authorization: Bearer <token delegado>`. Transporte Streamable HTTP sem
   sessão e com resposta JSON: `initialize`, `ping`, `tools/list` e `tools/call`. Notificação
   (sem `id`) recebe 202. `GET` e `DELETE` dão 405. O token de serviço sozinho recebe 403.

O token delegado também vale nas rotas normais da API, com o mesmo escopo.

- `tools/list` mostra só o que o perfil pode usar (`escopos` + `permite`, via `can()`).
  Ferramenta fora do perfil não existe para quem chama: `tools/call` responde `-32602`.
- Erro do service volta como `isError: true` com `[CATEGORIA] mensagem` e uma dica
  (`erros.ts`): `INVALID_INPUT`, `NOT_FOUND`, `UNAUTHORIZED`, `RATE_LIMITED`, `INTERNAL`.
- Limite: 60 `tools/call` por minuto por usuário (`limite.ts`, em memória).
- Cada `tools/call` grava `agente.ferramenta` no `audit_log` com nome, argumentos e duração,
  sem o resultado.

## Artefatos

Schemas zod em `packages/domain/src/artefatos.ts`. A lista é fechada e cada formato tem um
campo obrigatório próprio:

| `kind`       | Campo              | Uso                                   |
| ------------ | ------------------ | ------------------------------------- |
| `metric`     | `value`            | valor, unidade, variação, comparações |
| `bars`       | `bars`             | categorias com valor, séries          |
| `series`     | `points`           | mês a mês                             |
| `report`     | `columns` + `rows` | tabela com totais                     |
| `comparison` | `items`            | A x B                                 |
| `list`       | `items`            | veículos, pendências                  |
| `timeline`   | `events`           | histórico                             |
| `file`       | `url`              | relatório gerado                      |

Dinheiro em centavos inteiros (`unit: 'centavos'` ou `'centavos_por_litro'`; o schema recusa
casas decimais). Datas em ISO, no fuso de Cuiabá. O `McpService` valida o artefato antes de
responder: artefato fora do schema não sai (o texto segue) e o erro vai para o log.

## Acrescentar uma ferramenta

1. Ache o service que já responde a pergunta (indicadores, metas, nota, checklists, chamados,
   veículos, abastecimentos, postos, conciliação, fechamento...). Nada de SQL novo onde já há
   service. Se o módulo não exporta o service, acrescente em `exports` e importe o módulo em
   `mcp.module.ts` (e o service em `SERVICOS` / `montarFerramentas`, na mesma ordem de
   `ServicosFerramentas` em `ferramentas/catalogo.ts`).
2. Escreva a ferramenta no arquivo do assunto em `ferramentas/` com `ferramenta({...})`:
   - `nome` em snake_case pt-BR sem acento; `titulo` para pessoas; `descricao` curta para o
     modelo (o que responde e quando usar);
   - `entrada`: `z.object` em camelCase, com `.describe()` nos campos. O JSON Schema e os
     argumentos ficam em snake_case sozinhos. Reaproveite `periodoEntrada` e `areaEntrada` e
     passe a entrada pelo schema de filtros do próprio service (`filtrosXSchema.parse`);
   - `artefato`: o `kind` que a ferramenta sempre devolve;
   - `escopos`: todos exigidos. As do catálogo pedem `painel:ler` e mais o escopo do assunto
     (`veiculos:ler`, `checklists:ler`). Regra de papel extra vai em `permite`;
   - `executar(args, { usuario, agora })`: chame o service **com o `usuario` da sessão**. É ele
     que aplica o C4 (`escopoDaSessao`); nunca passe `{}` como escopo nem use o token de serviço.
     Devolva `{ resumo, artefato }`, com dinheiro via `centavos()` de `@frota/domain`.
3. Registre no `criarFerramentas` de `ferramentas/catalogo.ts`.
4. Testes:
   - unitário no `ferramentas/<assunto>.test.ts` com o service dublê e `rodar()` de
     `src/__fixtures__/mcp.ts` (ele já valida o artefato no schema);
   - o `mcp.banco.test.ts` roda todas as ferramentas no Postgres real (com
     `DATABASE_URL_TESTE`) para a gestão de frota e para um gestor de filial, e falha se o
     gestor receber placa, id ou nome de outra filial. Acrescente os argumentos da nova em
     `ARGUMENTOS` se ela precisar de algum;
   - atualize as contagens por papel em `ferramentas/catalogo.test.ts`.

LGPD: CPF e CNH nunca entram no artefato; telefone só como o service devolve (mascarado sem
`dados_pessoais:ler`). `precos_rede` é a única ferramenta sem recorte por área: os preços da
rede são os mesmos para todo mundo.

## Relatórios e gráficos (#102)

`ferramentas/arquivos.ts` acrescenta duas ferramentas só de leitura que devolvem um artefato
`file` (link de 15 min, nome, tipo e tamanho):

- `gerar_relatorio { tipo, formato: xlsx | pdf, filtros }`, com `tipo` em `gastos`,
  `bloqueios`, `economia`, `checklists`, `chamados`, `veiculos` ou `abastecimentos`. Roda a
  ferramenta de leitura do tipo (`LEITURA_DO_TIPO`) com a sessão de quem pede; `veiculos` e
  `abastecimentos` leem o service direto para trazer a frota inteira (até 1000 linhas), com
  a mesma permissão de `buscar_veiculo` e `abastecimentos_veiculo`. O artefato vira tabela
  e KPIs (`arquivos/tabela.ts`): XLSX com abas "Dados" e "Resumo" (`arquivos/xlsx.ts`,
  exceljs) ou PDF de uma página com a marca (`arquivos/pdf.ts`, pdfkit).
- `gerar_grafico { ferramenta, argumentos, titulo? }`: roda uma consulta que devolve `bars`
  ou `series` e desenha um PNG 1080×1080 (`arquivos/grafico.ts`: SVG montado à mão e
  rasterizado pelo resvg, sem navegador). O modelo não passa números: eles vêm da consulta.

Sem `dados_pessoais:ler`, `protegerRelatorio` mascara CPF, CNH e telefone no arquivo inteiro.
Cada arquivo grava `relatorio.gerado` (tipo, formato, filtros, linhas, tamanho) além do
`agente.ferramenta`. O arquivo vai para `relatorios/<usuario>/<uuid>.<ext>` pelo
`ArquivosTemporariosService` (`src/armazenamento/`): com S3, URL pré-assinada e lifecycle de
7 dias no bucket (`infra/terraform/modules/s3-evidencias`, regra `relatorios-temporarios`);
sem S3, link HMAC para `GET /arquivos/temporarios` a partir de `API_PUBLIC_URL`. Fonte Inter
em TTF de `@expo-google-fonts/inter` (`arquivos/marca.ts`).

## Dashboards (#107)

`McpService.consultar(nome, args, usuario)` roda uma ferramenta fora do protocolo para os
widgets de `src/dashboards/`: mesma checagem de perfil, de entrada e de artefato, com a sessão
de quem vê o dashboard. Não conta no limite de 60/min nem grava `agente.ferramenta` (o
`DashboardsService` tem limite próprio). Ferramenta nova do catálogo vira widget sozinha, menos
as de `FERRAMENTAS_FORA_DO_DASHBOARD` (`@frota/domain` › `dashboards.ts`) e as de `file`.
