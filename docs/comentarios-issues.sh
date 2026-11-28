#!/usr/bin/env bash
# Comenta nas issues já criadas as decisões de 28/11 10:01. Rode depois de `gh auth login`.
# DRY=1 bash docs/comentarios-issues.sh  (só mostra)
set -euo pipefail
REPO="ThiagoCarreiraVallim/hackstars-batch4-team2"
c() { if [ "${DRY:-0}" = "1" ]; then printf '\n--- #%s\n%s\n' "$1" "$2"; else gh issue comment "$1" -R "$REPO" -b "$2"; fi; }
c 6 "✅ Decisão (time, 28/11 10:01): a regra de abastecimento fora do normal é **personalizável na plataforma** (limites por veículo, filial ou tipo, editáveis pelo gestor). Valores iniciais: a confirmar com o cliente (issue #4). Ver docs/VALIDACAO-CLIENTE.md §3.5."
c 16 "✅ Decisão (time, 28/11 10:01): **cada pessoa tem cadastro único**. É a chave do vínculo veículo × utilizador e do reconhecimento pelo WhatsApp (F08). Ver docs/VALIDACAO-CLIENTE.md §3.5."
c 4 "Atualização: cadastro único por pessoa já está decidido. Seguem a validar: itens do checklist, valores iniciais da regra de abastecimento, troca de turno e modelos de documentos financeiros."
