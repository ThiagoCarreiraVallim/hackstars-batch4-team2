---
name: implementar-feature
description: Implementa uma funcionalidade F01 a F13 do docs/PLANNING.md de ponta a ponta neste monorepo (regra em packages/domain, tabela em packages/db, adaptador em packages/integrations, tela em apps/web), com testes, verificação e commit no padrão do repo. Use quando pedirem para fazer, continuar ou fatiar uma feature pelo ID ou pelo nome (ex. F03, ficha 360, bloqueio no Prime, fechamento mensal).
---

# Implementar uma feature F0x

## 0. Entender

1. Leia a feature em `docs/PLANNING.md` §4, a prioridade em §7 e os requisitos de §3 que se
   aplicam. Se o escopo estiver ambíguo, pergunte antes de codar.
2. Branch `feat/F0x-<slug>` a partir de `main`.
3. Fatie em entregas que funcionam sozinhas, na ordem abaixo. Pule a camada que não muda.

## 1. Domínio: `packages/domain` (skill `regra-dominio`)

Regra pura + schema zod + teste. É onde fica a lógica que a tela e o backend (ainda não
decidido) vão reaproveitar.

## 2. Banco: `packages/db` (skill `schema-banco`)

Tabela, coluna ou enum novo, migração revisada e seed simulado se a demo precisar.

## 3. Integração: `packages/integrations` (skill `importador-fornecedor`)

Dado de fora (Prime, CSV, fatura) entra validado com zod e com prévia de erros.

## 4. Backend

A ADR 0002 está aberta: **não crie `apps/api` nem escolha framework**. Se a feature precisa de
endpoint, rotina agendada ou webhook, pare e pergunte ao time como seguir. Deixe a lógica no
pacote para servir a qualquer opção.

## 5. Tela: `apps/web` (skill `tela-design-system`)

## 6. Requisitos que sempre valem

- [ ] R1 LGPD: CPF/CNH mascarados; sem máscara só com `dados_pessoais:ler`.
- [ ] R2 perfil: `can(user, escopo)` no servidor; escopo novo em `packages/auth/src/rbac.ts`.
- [ ] R4 auditoria: alteração, importação e aprovação gravam em `audit_log`.
- [ ] R5 evidência: foto ou PDF com SHA-256, data, GPS e responsável.
- [ ] R7: zod antes de gravar qualquer dado externo.
- [ ] R10: sugestão automática só vale depois que uma pessoa confirma.
- [ ] Dados de demo simulados (`simulado = true`); textos em pt-BR.
- [ ] Nomes em inglês: app, pacote e pasta nova (`apps/agent`, `packages/integrations`); kebab-case no monorepo, snake_case em pacote Python. Funções, textos de tela e regras de negócio seguem em pt-BR.

## 7. Verificar e commitar

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
git add <arquivos>
git commit -m "feat(F0x): <assunto em minúsculas, sem ponto final>"
```

- O pre-commit cobra teste para todo `.ts/.tsx` novo em `src/`. Se bloquear, escreva o teste
  (subagente `escritor-testes`). Nunca use `--no-verify`.
- Antes do PR, peça uma revisão ao subagente `revisor-pr`. PR com o template, título igual ao
  commit e `Fecha #<issue>`.
