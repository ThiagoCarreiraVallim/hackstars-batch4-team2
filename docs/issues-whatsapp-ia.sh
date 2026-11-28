#!/usr/bin/env bash
# Cria as issues da ideia central (WhatsApp + IA + validação). Rode depois de `gh auth login`.
# DRY=1 bash docs/issues-whatsapp-ia.sh  (só mostra)
set -euo pipefail
REPO="ThiagoCarreiraVallim/hackstars-batch4-team2"
mk() { if [ "${DRY:-0}" = "1" ]; then printf '\n--- %s\n%s\n' "$1" "$2"; else gh issue create -R "$REPO" -t "$1" -b "$2"; fi; }
mk "F08: agente de IA no WhatsApp (núcleo do MVP)" "Decisão do time (28/11). Ver docs/VALIDACAO-CLIENTE.md §3.4.
- [ ] Condutor manda mensagem e foto; a IA pergunta o que falta
- [ ] Cobre checklist (F03), abastecimento (F14) e ocorrência
- [ ] Cria RASCUNHO no sistema, nunca registro oficial direto
- [ ] Vincula veículo e utilizador (F01)
- [ ] Confirmar com os devs: número e API de teste do WhatsApp; plano B com conversa simulada
- [ ] LGPD: guardar só o necessário; auditoria
Dono: a definir"
mk "F15: fila de validação do gestor de frota" "O gestor só valida e define a sequência (revisão humana, R10).
- [ ] Lista de rascunhos vindos do WhatsApp
- [ ] Conferir, ajustar, aprovar ou devolver com pergunta
- [ ] Definir sequência/prioridade
- [ ] Aprovado vira registro oficial e alimenta painéis e alertas
Dono: a definir"
mk "F16 (Evolução): diretoria consulta pelo WhatsApp" "Futuro. A diretoria pergunta no WhatsApp e recebe informação personalizada; app opcional.
- [ ] Respostas respeitam permissão por perfil
- [ ] Fora do MVP
Dono: a definir"
