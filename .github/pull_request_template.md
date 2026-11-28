## O quê

<!-- Uma ou duas frases. Funcionalidade: F__ (PLANNING.md §4) -->

Fecha #

## Como testar

1.

## Checklist

- [ ] Título no formato `feat(F03): ...` (Conventional Commits)
- [ ] Testes unitários para o código novo (o pre-commit cobra)
- [ ] `pnpm lint && pnpm typecheck && pnpm test && pnpm build` passam
- [ ] Sem segredos nem `.env` no diff
- [ ] Dados pessoais (CPF/CNH) mascarados na tela (R1)
- [ ] Alterações relevantes gravam em `audit_log` (R4)
- [ ] Prints/GIF se mudou tela
