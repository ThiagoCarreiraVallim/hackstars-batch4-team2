#!/usr/bin/env bash
# Comenta nas issues #6 (F14), #5 (C1) e #18 (F08) o conhecimento do cliente. Rode depois de `gh auth login`.
# DRY=1 bash docs/comentarios-conhecimento.sh  (só mostra)
set -euo pipefail
REPO="ThiagoCarreiraVallim/hackstars-batch4-team2"
c() { if [ "${DRY:-0}" = "1" ]; then printf '\n--- #%s\n%s\n' "$1" "$2"; else gh issue comment "$1" -R "$REPO" -b "$2"; fi; }
c 6 "📌 Cliente (documentos 28/11): valores das regras de abastecimento. Padrão editável pelo gestor: média km/l (etanol 6–12, gasolina 9–13, diesel 5–13), tanque por modelo, horário 05:00–20:00 (a confirmar), intervalo mínimo 120 min, KM nunca menor que o anterior, máximo 3 abastecimentos por dia. O objetivo é avisar ANTES do bloqueio do Prime. Detalhes e conflitos a confirmar: docs/CONHECIMENTO-CLIENTE.md §A."
c 5 "📌 Cliente (checklist de papel, 28/11): C1 = Parte A inspeção visual (4 fotos externas + painel com hodômetro e combustível, marcação da avaria no desenho do veículo, marcar só itens com problema por grupos) + Parte B controle de utilização (saída e retorno, preenchido pelo WhatsApp). Gestor edita itens, fotos e perguntas. Criar novos checklists pelo cliente: fase 2. Modelo completo: docs/CONHECIMENTO-CLIENTE.md §B."
c 18 "📌 O agente deve conhecer os manuais do cliente (regras de bloqueio, o que fazer, quando acionar a frota: informar placa, posto e mensagem exata) e responder as dúvidas repetidas. Ver docs/CONHECIMENTO-CLIENTE.md §A."
