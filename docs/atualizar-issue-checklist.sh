#!/usr/bin/env bash
# Corrige a issue #5 (título e comentário) e informa a #17. Rode depois de `gh auth login`.
# DRY=1 bash docs/atualizar-issue-checklist.sh  (só mostra)
set -euo pipefail
REPO="ThiagoCarreiraVallim/hackstars-batch4-team2"
T="C1 · F03: checklist semanal obrigatório (4 fotos externas + hodômetro), gerenciado pelo gestor de frota"
C5="✏️ Correção (28/11, time): as '4 laterais' são as **fotos externas do veículo: frente, lateral direita, lateral esquerda e traseira** (mais o hodômetro, pedido pelo cliente). Quem gerencia o checklist é o **gestor de frota** (não 'a administração'): ele muda as instruções de cada foto, as perguntas e os níveis, e define quais perguntas ficam amarradas a quê e o que libera o quê, sobre um padrão. Ver docs/VALIDACAO-CLIENTE.md §3.6 e §3.7."
C17="✅ Decisão (28/11): o checklist C1 e os futuros são gerenciados pelo gestor de frota: instruções de cada foto, perguntas, níveis, vínculos (quais perguntas são amarradas a quê) e o que libera o quê, sobre um padrão. Configuração validada, versionada e com auditoria de quem mudou. Ver docs/VALIDACAO-CLIENTE.md §3.7."
if [ "${DRY:-0}" = "1" ]; then echo "--- #5 título: $T"; echo "$C5"; echo "--- #17"; echo "$C17"; else gh issue edit 5 -R "$REPO" -t "$T"; gh issue comment 5 -R "$REPO" -b "$C5"; gh issue comment 17 -R "$REPO" -b "$C17"; fi
