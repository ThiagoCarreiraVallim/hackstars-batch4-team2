# Roteiro da demo (rascunho)

Duração alvo: 5 min + perguntas. Dados simulados (seed), marcados como tal na tela.

| #   | Tempo | Cena                                                                                 | Funcionalidade |
| --- | ----- | ------------------------------------------------------------------------------------ | -------------- |
| 1   | 0:30  | Dor atual: fechamento de 2–3 h, checklist em papel, WhatsApp                         | contexto       |
| 2   | 1:00  | Gestora abre a ficha 360° de uma placa de Sinop: contrato, custos, linha do tempo    | F01            |
| 3   | 1:00  | Condutor faz o checklist no celular, sem sinal; sincroniza ao voltar                 | F03            |
| 4   | 0:45  | Veículo com checklist vencido aparece bloqueado no Prime; checklist feito → liberado | F04            |
| 5   | 0:45  | Importa CSV do Mobi7 com 2 linhas inválidas: prévia de erros, grava o resto          | F02            |
| 6   | 0:45  | Fechamento mensal em 1 clique: pacote PDF por filial                                 | F05            |
| 7   | 0:30  | Painel da diretoria + tela Antes × Depois                                            | F11            |

## Antes × Depois (PLANNING §6)

| Indicador                            | Hoje               | Com a solução                  |
| ------------------------------------ | ------------------ | ------------------------------ |
| Tempo do pacote mensal               | 2–3 h (até 2 dias) | ~10 min                        |
| Etapas do fechamento                 | ~8                 | 3 (enviar → revisar → aprovar) |
| % veículos com checklist em dia      | desconhecido       | > 90 % (com bloqueio F04)      |
| Tempo ocorrência → registro          | dias (WhatsApp)    | minutos (F08)                  |
| % dados consolidados automaticamente | ~0 %               | exibido no painel              |
| Manutenções com histórico completo   | parcial            | 100 % das importadas           |

## Preparação

- [ ] `pnpm infra:up && pnpm db:migrate && pnpm db:seed` na máquina da demo
- [ ] Usuários `demo_<papel>` criados (`LOGTO_DEMO_PASSWORD` + `pnpm logto:bootstrap`)
- [ ] `DEMO_ACESSO_RAPIDO=1` no web: o `/entrar` mostra "Contas de teste · entrar direto" (abre o
      Logto com `demo_<papel>` preenchido; a senha de demonstração é digitada lá) e o topo da
      gestão ganha "Trocar usuário (teste)" para quem entrou como `demo_*`
- [ ] CSV de exemplo: `packages/integrations/src/csv/__fixtures__/mobi7.csv`
- [ ] Vídeo de backup gravado (PLANNING §9, bloco 4)
