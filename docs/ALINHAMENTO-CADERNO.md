# Alinhamento com o caderno oficial (Frota em uma Única Visão)

Pergunta do desafio: "Como reunir os dados de cada veículo para reduzir o trabalho manual e dar à gestão uma visão atualizada da frota?"
Slogan: "Uma frota, uma visão, decisões no tempo certo."
Fonte: caderno de desafios (14 páginas). Conferido em 28/11/2026. O §7 diz que o registro operacional vale "conforme o escopo escolhido".
Legenda: EVENTO = desenvolver e entregar. SE SOBRAR = no evento, se houver tempo. FUTURO = só em arquivo.

## Critérios do §7 (problema resolvido)

| Pedido do caderno                                                                                                       | Como atendemos                                                                                                 | Onde          | Status |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------- | ------ |
| Visão por veículo: filial, departamento, condutor, tipo de contrato, situação e histórico em um registro                | Ficha do veículo com esses campos (próprio, Localiza, Transamérica, Locação das Américas) e a empresa do grupo | F01           | EVENTO |
| Uso de dados: integrar ou simular uma fonte e ter importação para quem não tem API                                      | Prime simulado (tem API) + importação de arquivos para Mobi7 e SigaSul                                         | F02           | EVENTO |
| Registro operacional: histórico consultável (checklists, manutenções, multas, danos ou atendimentos, conforme o escopo) | Checklist C1, abastecimento e chamados formam o histórico do veículo                                           | F03, F14, F08 | EVENTO |
| Informação gerencial: indicadores úteis a gestores e diretoria                                                          | Painel da frota em três visões: operacional, estratégica e diretoria                                           | F11           | EVENTO |
| Ganho demonstrável: comparar fluxo atual x proposto (tempo, etapas ou esforço)                                          | Tela antes x depois, em etapas e esforço                                                                       | F11           | EVENTO |

## O que o caderno descreve como problema e hipótese

| Pedido do caderno                                                                               | Como atendemos                                                                                                                           | Onde     | Status                         |
| ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------ |
| Fechamento: baixar faturas, notas e relatórios, conferir, reunir em um PDF único e assinar      | Pacote mensal por filial em PDF único, pronto para conferência e aprovação do gestor                                                     | F05      | ESCALA (decisão 28/11)         |
| Atendimento de frota por WhatsApp vira chamado com prazo, responsável e situação                | O pedido nasce como chamado no ERP; o gestor trata em um quadro (kanban); o solicitante acompanha o status e tem histórico com protocolo | F08, F15 | EVENTO                         |
| Qualidade dos dados: mostrar a origem e a atualidade de cada informação                         | Selo "origem e atualidade" nos dados da ficha e do painel                                                                                | F01, F11 | EVENTO                         |
| Checklist digital: fotos, data, responsável, km e condição; comparação com inspeções anteriores | C1 com tudo isso; checklist anterior ao lado do novo na ficha                                                                            | F03      | EVENTO (comparação: SE SOBRAR) |
| Checklist não feito gera bloqueio do abastecimento (API do Prime)                               | Aviso de checklist atrasado e bloqueio simulado no mock do Prime                                                                         | F04      | ESCALA                         |
| Controle de abastecimento (média, frequência, parâmetros)                                       | Regras do manual do cliente, editáveis, com aviso antes do bloqueio                                                                      | F14      | ESCALA (decisão 28/11)         |
| Documentos e pendências (CRLV, CNH)                                                             | Documentos dos operadores no cadastro (EVENTO); aviso de vencimento e bloqueio do cadastro (ESCALA)                                      | F01, F17 | EVENTO / ESCALA                |
| Histórico de manutenção e pneus (linha do tempo única)                                          | Fora do escopo escolhido                                                                                                                 | F09      | FUTURO                         |
| Multas e contestações                                                                           | Fora do escopo escolhido                                                                                                                 | F10, F18 | FUTURO                         |
| Conciliação de km abastecido x percorrido x faturado                                            | Fora do escopo escolhido                                                                                                                 | F06      | FUTURO                         |

## Exigências do §14

| Exigência                                                                             | Como atendemos                                                                                               | Status |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------ |
| LGPD: finalidade, necessidade, transparência, segurança, retenção                     | CNH e CPF mascarados; só o necessário; finalidade e retenção declaradas                                      | EVENTO |
| Controle de acesso por perfil e revisão periódica de permissões                       | Perfis (condutor, gestor de filial, gestão de frota, diretoria, financeiro, prestador, TI) e tela de revisão | EVENTO |
| Segurança: autenticação, credenciais, tráfego seguro, armazenamento protegido, backup | Login com perfis, HTTPS, segredos fora do código, armazenamento protegido                                    | EVENTO |
| Auditoria: alterações, aprovações, importações, checklists, decisões                  | Registro de auditoria consultável                                                                            | EVENTO |
| Integridade das evidências: foto, data e responsável ligados ao veículo e protegidos  | Hash da foto, data, local e responsável guardados                                                            | EVENTO |
| Localização e telemetria só para finalidade autorizada                                | Rotas visíveis só a perfis autorizados                                                                       | EVENTO |
| Integração segura: validar antes de processar                                         | Validação de arquivos e dados antes de gravar                                                                | EVENTO |
| Disponibilidade em campo (celular, conexão limitada)                                  | WhatsApp na frente e app que funciona com internet fraca                                                     | EVENTO |
| Usabilidade: formulários claros e rápidos                                             | Conversa curta no WhatsApp; checklist com poucos toques                                                      | EVENTO |
| Supervisão humana sobre alertas e recomendações                                       | O gestor valida tudo (fila de validação)                                                                     | EVENTO |

## Perfis do §12 e integrações do §13

- Usuários: gestão de frota, condutores, gestores de filial e departamento, diretoria, financeiro, serviços/comercial/peças, TI, locadoras e prestadores (acesso limitado).
- Integrações: Prime (tem API). Mobi7 (Localiza) e SigaSul (sem API): importação de arquivos.
