# Validação com o cliente — Amazônia Máquinas

> **Escopo vigente:** veja [ESCOPO-ATUAL.md](./ESCOPO-ATUAL.md). Ele vale sobre o que estiver diferente nas seções abaixo (28/11/2026).

> Fonte: conversa com o gestor de frotas da empresa (28/11/2026) e resumo de entrevista. São relatos do cliente, a confirmar.
> Sem nomes de pessoas neste arquivo (repositório público, LGPD). Referência de planejamento: [PLANNING.md](./PLANNING.md).

## 1. O que o cliente disse

- ~**160 usuários** do app (mecânicos, gestores, vendedores e outros que usam o mesmo veículo) e ~**130 veículos**. Não misturar os dois números.
- Frota própria + Localiza + terceiros.
- App **PWA**, alimentado por **WhatsApp** (o número recebe a mensagem, preenche o chamado, a pessoa só finaliza) ou direto no app.
- Avisos automáticos de pré-bloqueio por WhatsApp (informativos e restritivos).
- Bloqueio **multinível**: condutor, veículo, cartão ou o abastecimento em si.
- Painel gerencial: desempenho da filial, gastos, manutenção, metas. Relatórios por IA (a definir quais).
- A equipe de frota responde as mesmas perguntas várias vezes. Wiki/grupo de perguntas e respostas ajudaria.
- Custo do WhatsApp oficial (Meta): o cliente está ciente.
- Diferencial para a diretoria: facilidade de receber a informação; IA treinada para responder e documentar como o cliente trabalha.

## 2. Ordem de criticidade do cliente

| Nível | Pedido                                                                                                                                                                                          | Decisão do time  |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| 0     | Checklist **semanal obrigatório**: no mínimo fotos externas do veículo (frente, lateral direita, lateral esquerda e traseira) e do hodômetro. Gestor de frota gerencia o modelo e a programação | Fazer            |
| 1     | Divergência de abastecimento                                                                                                                                                                    | Fazer            |
| 2     | Unificação: fatura + nota fiscal + relatório de consumo por subunidade, mensal                                                                                                                  | Fazer            |
| 3     | Documentação válida: a IA valida CNH e CRLV (parte cadastral, opcional por cadastro; vencido bloqueia o cadastro até regularizar)                                                               | **Should** (F17) |

## 3. Mapa: cliente × plano (F01…F13)

| Pedido do cliente                | Onde está no plano | Ajuste proposto                                                                                           |
| -------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------- |
| Checklist semanal com fotos      | F03                | Mínimo: 4 fotos externas + hodômetro, sempre. Modelo e programação pelo gestor de frota (ver §3.6 e §3.7) |
| Divergência de abastecimento     | Não existe         | **Nova F14** (litros × consumo esperado; usa dados do Prime)                                              |
| Unificação fatura + NF + consumo | F05                | Incluir "por subunidade" e relatório mensal único                                                         |
| Painel do gestor                 | F11                | Incluir meta por filial                                                                                   |
| Entrada pelo WhatsApp            | F08 (Should)       | Subir para **Must** e virar o **núcleo**: agente de IA que coleta (ver §3.4)                              |
| Pré-bloqueio e bloqueio          | F04                | Estender para 4 níveis (condutor, veículo, cartão, abastecimento). No MVP: simulado/mock                  |
| Cerca virtual com rastreio       | Não existe         | Fase 2                                                                                                    |
| Previsão de manutenção           | F09 (parcial)      | Fase 2                                                                                                    |
| Wiki e perguntas e respostas     | F12 (parcial)      | Fase 2                                                                                                    |
| Relatórios personalizados por IA | F11/F12            | Fase 2; listar com o cliente quais interessam                                                             |

## 3.1 Escopo final: MVP × Evolução do aplicativo

Regra do time (28/11): o que não foi falado na conversa com o cliente sai do MVP e vira **evolução do aplicativo**.

| Fica no MVP                                                                                                      | Por quê                                                                |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| F01 · Ficha 360° do veículo (versão simples) + vínculo veículo × utilizador                                      | Caderno oficial (visão por veículo e histórico) e ideia do time (§3.2) |
| F02 · Prime (mock) + importação CSV                                                                              | Exigido pelo caderno oficial (uma fonte + importação sem API)          |
| F03 · C1: checklist semanal obrigatório (fotos externas + painel), gerenciado pelo gestor de frota               | Prioridade 0 do cliente (§3.6 e §3.7)                                  |
| F14 · Divergência de abastecimento (nova)                                                                        | Prioridade 1 do cliente                                                |
| F05 · Pacote mensal por filial em PDF único (fatura + nota + consumo), para conferência e aprovação              | Prioridade 2 do cliente e descrição do caderno                         |
| F11 · Painel do gestor + antes × depois                                                                          | Pedido do cliente e exigido pelo caderno                               |
| F08 · Agente de IA no WhatsApp                                                                                   | Ideia central do time (§3.4)                                           |
| F15 · Fila de validação do gestor                                                                                | Ideia central do time: o gestor só valida (§3.4)                       |
| M0 · Núcleo modular e configurável (categorias de checklist, permissões, módulos)                                | Decisão do time (§3.3)                                                 |
| F04 · Avisos e bloqueio multinível (simulado no mock)                                                            | Pedido do cliente (Should)                                             |
| F17 · Documentação válida no cadastro (CNH e CRLV; o gestor liga por cadastro; vencido bloqueia até regularizar) | Prioridade 3 do cliente (Should)                                       |

| Vai para Evolução do aplicativo                                                                         | Origem                                       |
| ------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| F06 · Conciliação de km                                                                                 | Plano do time, não falado com o cliente      |
| F07 · Linha do tempo de danos + dossiê de devolução                                                     | Plano do time                                |
| F09 · Manutenção e pneus                                                                                | Plano do time                                |
| F10 · Multas                                                                                            | Futuro (o caderno aceita o escopo escolhido) |
| F18 · Controle de contestações (cobranças de locadora e multas)                                         | Futuro                                       |
| F12 · Copiloto em linguagem natural                                                                     | Plano do time                                |
| F13 · Ranking de conformidade por filial                                                                | Plano do time                                |
| Cerca virtual com rastreio                                                                              | Cliente: fase 2                              |
| Previsão de manutenção e km                                                                             | Cliente: fase 2                              |
| Wiki e perguntas e respostas por WhatsApp                                                               | Cliente: fase 2                              |
| F16 · Diretoria consulta pelo WhatsApp (IA responde por perfil)                                         | Time: futuro                                 |
| F17b · Aviso ao gestor das CNHs que vencem no próximo mês e novo aviso 10 dias antes de cada vencimento | Cliente: futuro                              |
| F03b · O cliente cria novos checklists direto na plataforma                                             | Cliente: fase 2                              |
| F03c · Checklists situacionais (manutenção, devolução)                                                  | Cliente: adicional futuro modular            |
| Relatórios personalizados por IA                                                                        | Cliente: fase 2                              |
| Bloqueio real (não simulado)                                                                            | Cliente: fase 2                              |

> Conferência com o caderno oficial: ver [ALINHAMENTO-CADERNO.md](./ALINHAMENTO-CADERNO.md).

## 3.2 Veículo + utilizador (ideia do time, 28/11)

O mesmo veículo é usado por mais de uma pessoa (mecânico, gestor, vendedor e outros). O sistema deve saber **quem usou o veículo e quando**.

- Novo vínculo: **veículo × utilizador × período** (início, fim, tipo: titular ou eventual).
- Checklist (F03): registra o utilizador do momento. Assim, dano novo aponta quem estava com o veículo.
- Abastecimento (F14): cada abastecimento liga a um utilizador. A divergência mostra de quem foi.
- Bloqueio (F04): pode bloquear só o utilizador, sem parar o veículo.
- Painel (F11): consumo e ocorrências por utilizador, com acesso só para perfis autorizados.
- Como entra no MVP: início do uso por botão no app ou mensagem de WhatsApp ("peguei o veículo ABC1D23"). Fim do uso do mesmo jeito.
- LGPD (R1, R6): declarar a finalidade (controle operacional) e limitar quem vê o histórico por pessoa.
- A confirmar com o cliente: o utilizador tem cadastro único (matrícula/CPF mascarado)? Há troca de turno com horário fixo?

## 3.3 Arquitetura modular e configurável (decisão do time, 28/11)

Time: **FrotAI**. O app é modular. O MVP começa com um checklist inicial, mas ele deve crescer sem refazer o código.

- **Checklist dinâmico:** o modelo (perguntas, fotos, regras do tipo "se tem dano, pede fotos") fica em configuração. Dá para incluir mais perguntas e mais fotos.
- **Módulos ligáveis:** Checklist, Abastecimento, Fechamento, Painel, Chamados/WhatsApp, Permissões. Cada um liga ou desliga por perfil e por filial.
- **Permissões e bloqueios configuráveis:** regras por perfil, veículo, condutor, cartão e abastecimento, sem novo deploy.
- **MVP:** configuração por arquivo ou tabela, com validação (zod). Tela visual para montar o checklist: **F03b**, fase seguinte (Could).
- **Por quê:** a banca avalia escopo viável (CP1) e o cliente quer evoluir. Receita recorrente depende de a mesma base servir a outros clientes.
- **Impacto no plano:** F03 passa a usar o modelo configurável. F04 usa as mesmas regras de permissão. Nova tarefa de fundação: **M0 · núcleo modular**.

## 3.4 Ideia central: WhatsApp na frente, IA coleta, gestor valida (decisão do time, 28/11)

```
Condutor / mecânico / vendedor ──WhatsApp──▶ Agente de IA ──rascunho──▶ Fila de validação ──▶ Registro oficial ──▶ Painéis e alertas
                                          (pergunta o que falta)        (gestor de frota:
                                                                         confere, ajusta,
                                                                         aprova, ordena)
```

- A **frente é o WhatsApp**. A IA conversa, pede o que falta (fotos, km, litros, placa), estrutura os dados e cria um **rascunho** no sistema.
- O **gestor de frota só valida e define a sequência** (fila de prioridade). Revisão humana obrigatória (R10). Nada vira registro oficial sem aprovação.
- O **app (PWA)** dá a cada perfil as visões e informações relevantes. A troca de informação acontece, em geral, pelo WhatsApp; também pode ser feita no app.
- **Futuro (F16):** a **diretoria** pergunta no WhatsApp e recebe informação personalizada, com permissão por perfil. O app é opcional.
- **Impacto:** F08 deixa de ser "entrada simples" e vira o **núcleo** do MVP. Nova **F15** (fila de validação do gestor). F03, F14 e F05 passam a ser alimentadas pela conversa.
- **Riscos para confirmar com os devs:** número e API do WhatsApp no evento (conta de teste); custo da Meta (o cliente já sabe); plano B: tela de conversa simulada na demo. LGPD: a IA só guarda o necessário e registra auditoria.

## 3.5 Decisões do time (28/11, 10:01)

- **Regra de abastecimento fora do normal é personalizável na plataforma** (F14): limites por veículo, filial ou tipo, editáveis pelo gestor sem novo deploy. Os valores iniciais ainda saem do cliente.
- **Cada pessoa tem cadastro único** (F01): é a chave do vínculo veículo × utilizador e do reconhecimento pelo WhatsApp (F08).

## 3.6 Correção do cliente sobre o checklist (28/11, ~10:50)

O gestor de frotas do cliente confirmou os itens 1, 2, 3 e 5 da proposta e corrigiu o item 4:

- O checklist **semanal** precisa ter, **no mínimo, fotos externas do veículo (frente, lateral direita, lateral esquerda e traseira) e do hodômetro**. A ideia anterior ("sem dano, não pede fotos") **não vale mais**.
- O checklist é **gerenciado pelo gestor de frota**: ele define o modelo (mais fotos e perguntas) e a **programação** (ex.: semanal obrigatório). A pessoa preenche **quando estiver disponível**, dentro do prazo.
- **Categorias:** **obrigatórios** (programados) e **esporádicos/situacionais** (quando acontece algo específico, como manutenção ou devolução). Os situacionais são **adicional futuro, modular** (F03c).
- No MVP: só o checklist obrigatório e programável. A F04 (checklist atrasado → aviso/bloqueio) usa a mesma programação.

## 3.7 C1 e gestão pelo gestor de frota (decisão do time, 28/11)

- **C1 · checklist semanal obrigatório:** fotos externas do veículo: **frente, lateral direita, lateral esquerda e traseira** (mais o hodômetro, pedido pelo cliente).
- Existe um **padrão** pronto, mas o **gestor de frota gerencia** (sem pedir código):
  - as **instruções de cada foto** (texto e exemplo);
  - as **perguntas** e os **níveis**;
  - **quais perguntas são amarradas a quê** (dependências) e **o que libera o quê** (regras do tipo "se a resposta for X, pede Y ou libera Z").
- Vale para o C1 e para qualquer checklist futuro (F03c). Parte do **M0**.
- Para os devs: modelo em configuração validada (zod), versionado, com registro de auditoria de quem mudou o quê. Tela visual: F03b (Could).

## 4. Decisões e pendências do time

**Decididas em 28/11:** criar F14, F15, F16, F17 e M0; subir a F08 para Must e torná-la o núcleo; mover F06, F07, F09, F10, F12 e F13 para Evolução; checklist C1 semanal obrigatório gerenciado pelo gestor de frota; cadastro único por pessoa.

**Em aberto:**

1. F04 multinível: simular os 4 níveis no mock do Prime ou só o nível "abastecimento"?
2. Subir a F17 (documentação) de Should para Must?
3. Quem é dono de cada tarefa (a banca pergunta isso no CP1).
4. O time aprovar este PR (muda o escopo do `PLANNING.md` §7).

## 5. Critérios da banca no CP1 (slide do evento)

1. A equipe compreendeu o problema real e definiu uma proposta de valor pertinente ao desafio da âncora?
2. O produto tem escopo tecnicamente viável e condições objetivas de conclusão durante o hackathon?
3. A equipe estruturou uma execução coordenada, com responsabilidades claras e competências mobilizadas?

## 6. Perguntas abertas para o cliente

**Já respondidas (28/11):** itens do checklist (formulário de papel é o usado), valores da regra de abastecimento (manual de bloqueios), horário 05:00 às 21:00 (Cuiabá), tanque editável (Strada 58 L, Oroch 45 L), cadastro único, prioridade 3 (documentação).

**Ainda abertas:**

1. Troca de turno: há horário fixo?
2. Exemplos anonimizados: fatura, nota fiscal, relatório de consumo, export Mobi7/SigaSul.
3. As faixas de média km/l são por combustível ou também por veículo?
4. Qual número de WhatsApp usar no teste. Quem aprova o piloto.
5. Financeiro e preço: depois do MVP.
