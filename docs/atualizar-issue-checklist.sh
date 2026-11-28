#!/usr/bin/env bash
# Corrige a issue #5 (checklist) e comenta a decisão do cliente. Rode depois de `gh auth login`.
# DRY=1 bash docs/atualizar-issue-checklist.sh  (só mostra)
set -euo pipefail
REPO="ThiagoCarreiraVallim/hackstars-batch4-team2"
T="F03: checklist semanal obrigatório (4 laterais + hodômetro), programável pela administração"
C="📌 Cliente disse (28/11 ~10:50, gestor de frotas, no evento): ideia aprovada (itens 1, 2, 3 e 5). Correção do item 4: o checklist semanal precisa ter pelo menos as fotos das quatro laterais e do hodômetro. É controlado pela administração e pode ser preenchido quando a pessoa estiver disponível; dá para programar (ex.: semanal obrigatório). Categorias: obrigatórios e esporádicos/situacionais; os situacionais são adicional futuro modular (F03c).
Impacto: a regra antiga ('sem dano, pula evidências') não vale mais. Modelo e programação ficam em configuração (M0). Vídeo e checklists de manutenção/devolução: Evolução. Ver docs/VALIDACAO-CLIENTE.md §3.6."
if [ "${DRY:-0}" = "1" ]; then echo "--- #5 título: $T"; echo "$C"; else gh issue edit 5 -R "$REPO" -t "$T"; gh issue comment 5 -R "$REPO" -b "$C"; fi
