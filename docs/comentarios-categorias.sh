#!/usr/bin/env bash
# Comenta nas issues #5, #17 e #6 as decisões de 28/11 (categorias de checklist e respostas do cliente). Rode depois de `gh auth login`.
# DRY=1 bash docs/comentarios-categorias.sh  (só mostra)
set -euo pipefail
REPO="ThiagoCarreiraVallim/hackstars-batch4-team2"
C="✅ Decisão (28/11): o gestor de frota também cria CATEGORIAS de checklist (ex.: obrigatórios, situacionais) e define se cada categoria é obrigatória ou não, além de itens, fotos, perguntas, níveis e programação. No MVP isso é configuração do padrão (modelo de dados da M0). A tela para o cliente criar checklists novos continua na fase 2 (F03b). Ver docs/CONHECIMENTO-CLIENTE.md §B."
C6="📌 Cliente respondeu (28/11): horário permitido de abastecimento = 05:00 às 21:00 (horário de Cuiabá). Capacidade do tanque: editável pelo gestor de frota, por modelo; usar agora Strada 58 L e Oroch 45 L (Uno 48 L, Polo 52 L dos documentos). O formulário de checklist de papel é o usado (grupo de empresas, tudo Amazônia Máquinas). Ver docs/CONHECIMENTO-CLIENTE.md §A."
if [ "${DRY:-0}" = "1" ]; then echo "--- #5 e #17"; echo "$C"; echo "--- #6"; echo "$C6"; else gh issue comment 5 -R "$REPO" -b "$C"; gh issue comment 17 -R "$REPO" -b "$C"; gh issue comment 6 -R "$REPO" -b "$C6"; fi
