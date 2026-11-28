#!/usr/bin/env bash
# Cria as issues da validação com o cliente. Rode depois de `gh auth login`.
# Uso: bash docs/issues-validacao.sh            (cria)
#      DRY=1 bash docs/issues-validacao.sh      (só mostra)
set -euo pipefail
REPO="ThiagoCarreiraVallim/hackstars-batch4-team2"
mk() { # titulo, corpo
  if [ "${DRY:-0}" = "1" ]; then printf '\n--- %s\n%s\n' "$1" "$2"; else gh issue create -R "$REPO" -t "$1" -b "$2"; fi
}
mk "F00: validar ideia com o cliente (gestor de frotas e TI)" "Objetivo: o cliente confirma o escopo do MVP.
Ref: docs/VALIDACAO-CLIENTE.md §6.
- [ ] Itens do checklist
- [ ] Regra de divergência de abastecimento
- [ ] Exemplos anonimizados (fatura, NF, consumo, Mobi7/SigaSul)
- [ ] Número de WhatsApp de teste
- [ ] Quem aprova o piloto
Dono: a definir"
mk "F03: checklist seletivo (sem dano, pula evidências; meta ≤ 15 min)" "Prioridade 0 do cliente.
- [ ] Itens: dano, conservação, odômetro, pneus, óleo
- [ ] Sem dano: pula fotos de evidência
- [ ] Com dano: fotos guiadas
- [ ] Histórico no veículo (F01)
Dono: a definir"
mk "F14: divergência de abastecimento" "Prioridade 1 do cliente (nova funcionalidade).
- [ ] Compara litros abastecidos × consumo esperado por veículo
- [ ] Alerta ao gestor, com revisão humana (R10)
- [ ] Dados do Prime (mock)
Depende de: regra do cliente (F00)
Dono: a definir"
mk "F05: fechamento mensal unificado (fatura + NF + consumo por subunidade)" "Prioridade 2 do cliente.
- [ ] Importa fatura, NF e relatório de consumo
- [ ] Consolida por subunidade, por mês
- [ ] Mostra tempo antes × depois
Dono: a definir"
mk "F11: painel do gestor (filial, gastos, manutenção, metas)" "- [ ] Desempenho por filial
- [ ] Gastos e manutenção
- [ ] Metas por filial
Dono: a definir"
mk "F08: entrada pelo WhatsApp (subir para Must)" "- [ ] A mensagem vira chamado pré-preenchido
- [ ] A pessoa só finaliza no app
- [ ] Custo da Meta é conhecido pelo cliente
Dono: a definir"
mk "F04: bloqueio e pré-bloqueio multinível" "Níveis: condutor, veículo, cartão, abastecimento. Avisos por WhatsApp (informativos e restritivos).
- [ ] Decidir o que fica simulado no mock do Prime
Dono: a definir"
mk "Pitch (3 min), demo e antes × depois" "- [ ] Roteiro de demo
- [ ] Número antes × depois do fechamento
- [ ] 1 ensaio
Dono: a definir"
mk "Proposta comercial (rascunho)" "Preço e financeiro: depois do MVP, por decisão do time.
- [ ] Escopo, prazo, custos de terceiros (WhatsApp/Meta)
Dono: a definir"
mk "F01: ficha 360° do veículo (versão simples)" "Base do MVP (exigido pelo caderno): visão por veículo com filial, condutor, contrato, situação e histórico.
Dono: a definir"
mk "F02: Prime (mock) + importação CSV Mobi7/SigaSul" "Base do MVP (exigido pelo caderno): uma fonte de dados + importação sem API, com validação.
Dono: a definir"
mk "Evolução do aplicativo (fora do MVP)" "Itens fora do MVP. Ver docs/VALIDACAO-CLIENTE.md §3.1.
- [ ] F06 Conciliação de km
- [ ] F07 Linha do tempo de danos + dossiê de devolução
- [ ] F09 Manutenção e pneus
- [ ] F10 Multas e documentos
- [ ] F12 Copiloto em linguagem natural
- [ ] F13 Ranking de conformidade por filial
- [ ] Cerca virtual com rastreio
- [ ] Previsão de manutenção e km
- [ ] Wiki e perguntas e respostas por WhatsApp
- [ ] Relatórios personalizados por IA
- [ ] Bloqueio real (não simulado)"
mk "F01: vínculo veículo × utilizador (por período)" "Ideia do time (28/11): o mesmo veículo tem mais de um utilizador. Ver docs/VALIDACAO-CLIENTE.md §3.2.
- [ ] Tabela de vínculo: veículo, utilizador, início, fim, tipo (titular/eventual)
- [ ] Início e fim do uso pelo app ou pelo WhatsApp
- [ ] Checklist e abastecimento ligam ao utilizador do momento
- [ ] Acesso ao histórico por pessoa só para perfis autorizados (LGPD)
- [ ] Confirmar com o cliente: cadastro único e troca de turno
Dono: a definir"
