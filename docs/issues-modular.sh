#!/usr/bin/env bash
# Cria a issue do núcleo modular. Rode depois de `gh auth login`.
# DRY=1 bash docs/issues-modular.sh  (só mostra)
set -euo pipefail
REPO="ThiagoCarreiraVallim/hackstars-batch4-team2"
mk() { if [ "${DRY:-0}" = "1" ]; then printf '\n--- %s\n%s\n' "$1" "$2"; else gh issue create -R "$REPO" -t "$1" -b "$2"; fi; }
mk "M0: núcleo modular (módulos, checklist dinâmico, permissões e bloqueios configuráveis)" "Decisão do time (28/11). Ver docs/VALIDACAO-CLIENTE.md §3.3.
- [ ] Modelo de checklist em configuração: perguntas, fotos, regras condicionais (ex.: sem dano, pula evidências)
- [ ] Incluir mais perguntas e mais fotos sem mudar código
- [ ] Módulos ligam e desligam por perfil e por filial
- [ ] Permissões e bloqueios por regra (perfil, veículo, condutor, cartão, abastecimento), sem novo deploy
- [ ] Validação da configuração (zod) e registro de auditoria da mudança
- [ ] F03b (Could): tela visual para montar o checklist
Dono: a definir"
