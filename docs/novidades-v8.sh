#!/usr/bin/env bash
# Cria a issue F17 e comenta nas issues #5 e #18. Rode depois de `gh auth login`.
# DRY=1 bash docs/novidades-v8.sh  (só mostra)
set -euo pipefail
REPO="ThiagoCarreiraVallim/hackstars-batch4-team2"
F17="Prioridade 3 do cliente (28/11): documentação válida. Parte CADASTRAL (pessoa e veículo), fora do checklist. Ver docs/CONHECIMENTO-CLIENTE.md §D.
- [ ] Módulo opcional: o gestor liga ou desliga
- [ ] CNH do condutor e CRLV do veículo, com data de vencimento e prazo de envio antes de vencer
- [ ] A IA lê o documento (foto) e confere validade, nome (cadastro único) e placa (veículo)
- [ ] Avisa antes do prazo (WhatsApp)
- [ ] Gestor confirma (revisão humana, R10)
- [ ] LGPD: CNH mascarada, só o necessário, finalidade e retenção declaradas, auditoria
Nível: Should (o time pode subir para Must)
Dono: a definir"
C5="✅ Decisão (28/11): validação de foto pela IA. Ao criar um campo de foto, o gestor envia fotos-MODELO. A IA compara e reconhece se a foto enviada é a certa (ex.: pediu o hodômetro e veio o pneu: recusa e pede de novo). A foto aprovada ainda passa pela revisão do gestor. Ver docs/CONHECIMENTO-CLIENTE.md §C."
C18="📌 O agente do WhatsApp deve também receber fotos de documentos (F17, parte cadastral) e conferir se a foto enviada é a pedida (fotos-modelo do gestor). O agente atual já repassa a imagem ao modelo (ex.: ler km do painel). Ver docs/CONHECIMENTO-CLIENTE.md §C e §D."
if [ "${DRY:-0}" = "1" ]; then echo "--- nova issue F17"; echo "$F17"; echo "--- #5"; echo "$C5"; echo "--- #18"; echo "$C18"; else gh issue create -R "$REPO" -t "F17: documentação válida no cadastro (IA valida CNH e CRLV)" -b "$F17"; gh issue comment 5 -R "$REPO" -b "$C5"; gh issue comment 18 -R "$REPO" -b "$C18"; fi
