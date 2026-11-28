# Agentes de IA (Claude Code e Kiro)

O que o repositório oferece para agentes e como usar. As regras do projeto estão no
[AGENTS.md](../AGENTS.md).

## Contexto em camadas

| Camada     | Fonte (edite aqui)                                                                                  | Claude Code                       | Kiro                                           |
| ---------- | --------------------------------------------------------------------------------------------------- | --------------------------------- | ---------------------------------------------- |
| Geral      | `AGENTS.md`                                                                                         | `@AGENTS.md` no `CLAUDE.md`       | lê `AGENTS.md` direto                          |
| Área       | `CLAUDE.md` em `apps/web`, `packages/{domain,db,integrations,auth}`, `infra`, `src/agente-whatsapp` | carrega ao mexer na pasta         | steering `area-*` (`fileMatch`)                |
| Skills     | `.claude/skills/<nome>/SKILL.md`                                                                    | skill (pela descrição ou `/nome`) | steering `skill-*` (`auto` ou `/skill-<nome>`) |
| Subagentes | `.claude/agents/<nome>.md`                                                                          | subagente                         | steering `agente-*` (manual: `#agente-<nome>`) |

O steering em `.kiro/steering/` é **gerado** e só contém frontmatter e uma referência
`#[[file:...]]` para a fonte, então não há texto copiado. Não edite esses arquivos. Mexeu numa
fonte, rode:

```bash
pnpm agents:sync     # gera o steering e confere tudo
pnpm agents:check    # só confere (o lint-staged roda no commit)
```

O teste `packages/config/scripts/agent-context.test.mjs` faz a mesma conferência no
`pnpm test` e na CI.

## Skills

| Skill                   | Quando usar                                                         |
| ----------------------- | ------------------------------------------------------------------- |
| `implementar-feature`   | fazer ou continuar uma F01…F13 de ponta a ponta, até o commit       |
| `regra-dominio`         | regra pura ou schema zod em `packages/domain`                       |
| `schema-banco`          | tabela, coluna, enum ou migração Drizzle; `audit_log`; seed         |
| `importador-fornecedor` | CSV ou Excel de rastreador, fatura, multa; contrato do Prime e mock |
| `infra-local`           | subir ou parar o docker, porta ocupada no Windows, primeiro uso     |
| `tela-design-system`    | tela ou componente em `apps/web` e `packages/ui`                    |

## Subagentes

| Subagente         | Quando usar                                                                   |
| ----------------- | ----------------------------------------------------------------------------- |
| `revisor-pr`      | antes de abrir ou atualizar PR: revisa o diff contra as regras do repo; só lê |
| `escritor-testes` | pre-commit bloqueou por falta de teste ou a cobertura caiu abaixo de 80 %     |

Claude Code: peça "use o subagente revisor-pr" ou abra `/agents`. Kiro: cite
`#agente-revisor-pr` no chat.

## Permissões e guarda (Claude Code)

`.claude/settings.json` é versionado e vale para todo mundo:

- **Liberados sem pergunta:** `pnpm lint`, `typecheck`, `test`, `build`, `format`, testes por
  pacote, `turbo`, `git status/diff/log/show`, `docker compose ps/logs`,
  `terraform fmt/validate/plan` e `init -backend=false`, `tflint`.
- **Negados:** `--no-verify` e `git commit -n`, push forçado, `terraform apply/destroy`,
  `docker compose down -v`, `git reset --hard`, `git clean -f`, ler `.env` reais,
  `*.tfstate` e `~/.aws`, buscar segredo na AWS (`get-secret-value`, `create-access-key`).
- **Hook `PreToolUse`** (`.claude/hooks/guard-bash.mjs`, Node, sem dependências): pega as
  variações que a negação por prefixo deixa passar (`terraform -chdir=... apply`,
  `HUSKY=0`, flag no meio do comando). Regras e testes em
  `packages/config/scripts/agent-guard-lib.mjs`. É uma segunda barreira, não garantia.

Preferências pessoais vão em `.claude/settings.local.json` (ignorado pelo git). O Kiro não lê
esse arquivo: as mesmas regras chegam a ele pelo `AGENTS.md`, e os comandos confiáveis ficam
na configuração de cada pessoa.

## Pendências

- [ ] MCP (`.mcp.json`) com Postgres local só leitura, por variável de ambiente.
- [ ] Hooks do Kiro (`.kiro/hooks/`) e template de spec para o fluxo de 48 h.
- [ ] Hook de formatação ao editar: ficou de fora porque o lint-staged já formata no commit.
