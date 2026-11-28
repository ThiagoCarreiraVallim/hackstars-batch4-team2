@AGENTS.md

## Claude Code

- O contexto geral vem do `AGENTS.md` (importado acima). Edite lá, não aqui.
- Cada área tem `CLAUDE.md` próprio, carregado quando você mexe na pasta.
- Skills em `.claude/skills/`, subagentes em `.claude/agents/`, permissões e hook em
  `.claude/settings.json`. Quando usar cada um: `docs/AGENTES.md`.
- Mudou um `CLAUDE.md`, skill ou subagente: rode `pnpm agents:sync` (gera o steering do Kiro).
