# Escopo atual da FrotAI (28/11/2026)

> Este documento vale sobre o que estiver diferente em `VALIDACAO-CLIENTE.md` §3.1 e no quadro do `PLANNING.md` §7.

**O produto:** um SaaS de gestão de frota com inteligência artificial. É um sistema só, e não duas ferramentas: a IA está dentro do cadastro, do checklist, dos chamados e dos painéis. A pessoa usa pelo WhatsApp ou pelo ERP, entrando pelo número de telefone, cruzado com o cadastro. Vendido por assinatura, por módulo e por filial. O MVP é feito para uma empresa e já nasce modular.

**Pergunta do desafio:** como reunir os dados de cada veículo para reduzir o trabalho manual e dar à gestão uma visão atualizada da frota?

O QUE VAMOS ENTREGAR

1. Atendimento pelo WhatsApp: a pessoa manda mensagem e foto, e o assistente registra tudo no ERP. A pessoa entra pelo número de telefone, cruzado com o cadastro.
2. Checklist semanal do veículo, pelo WhatsApp ou pelo ERP: fotos, odômetro e perguntas simples de manutenção ("tem algum defeito ou mau funcionamento?"). O gestor ajusta perguntas, fotos e regras do checklist sozinho.
3. Cadastro único de pessoas e veículos: ficha de cada veículo e documentos dos operadores. O número de telefone é a base, e cada pessoa pode ter mais de um.
4. Chamados: cada pedido já nasce aberto no ERP, com prazo e responsável. O gestor valida, trata e resolve em um quadro (kanban). Quem pediu acompanha o status e tem o histórico com protocolo.
5. Painel da frota, com o antes e depois, em três visões: operacional, estratégica e diretoria.

O QUE VAMOS ESCALAR
• Aviso de abastecimento fora do normal, antes de dar problema
• Fechamento do mês pronto: um arquivo por filial
• Visões por pessoa, setor e veículo, alinhadas ao jeito do cliente
• Diretoria consulta tudo pelo WhatsApp
• Cliente cria os próprios checklists
• Bloqueio do abastecimento quando o checklist atrasa
• Aviso de vencimento de CNH e de documentos
• Lembrete automático do checklist
• Multas e contestação de cobranças
• Histórico de manutenção e pneus
• Conferência de quilômetros: abastecido, rodado e cobrado
• Cerca virtual e aviso de manutenção antes de quebrar
• Relatórios automáticos

## Base técnica do MVP (exigência do caderno §7)

- Núcleo modular e configurável, perfis de acesso e registro de auditoria.
- Uma fonte de dados simulada (Prime) e importação de arquivos para quem não tem API (Mobi7 e SigaSul).

## Como vender (SaaS por módulo, sem preços por enquanto)

- **Básico:** cadastro único, checklist e chamados.
- **Controle:** abastecimento e documentos com aviso.
- **Gestão:** painéis, fechamento do mês, manutenção e multas.
- Começa em uma filial e cresce com o cliente. A mesma plataforma serve a outras empresas.

## Atrativos para a empresa contratar

- **Piloto de 30 dias em uma filial:** semana 1 entrar (cadastro por telefone), semana 2 usar (checklist e chamados), semana 3 medir, semana 4 decidir com o relatório do antes e depois. Sem trocar de sistema. Condições comerciais a combinar.
- **Nota da Frota por filial (proposta):** nota de 0 a 100 com checklists em dia, chamados no prazo, cadastros completos e tempo de resposta. Usa dados que o MVP já coleta.

## Situação no código (28/11/2026)

Itens da lista "escalar" que já existem ou estão em construção no código. Não mudam a
prioridade acima; só evitam retrabalho.

- **Regras de abastecimento (F14):** o agente do WhatsApp já explica a recusa do Prime com as 6
  regras do manual e diz a litragem que passa. As regras são editáveis em Configurações.
- **Chamado silencioso:** toda conversa no WhatsApp já abre um atendimento com protocolo
  (`OS-AAAAMMDD-NNNN`). A pessoa só vê o protocolo se perguntar.
- **Utilização do veículo:** peguei, devolvi e passar a outro condutor, pelo WhatsApp e pelo app.
- **Cadastro pelas planilhas do cliente:** importação da relação de veículos (empresa do grupo,
  filial, departamento, contrato, uso coletivo) e do orçamento previsto × realizado.
- **Backend:** API NestJS + Postgres com login pelo Logto (ADR 0005) e deploy na AWS (ADR 0006).

A conferir no código para atender este escopo:

- Mais de um telefone por pessoa, e o telefone como chave de entrada no WhatsApp e no ERP.
- Painel em três visões: operacional, estratégica e diretoria.
- Nota da Frota por filial (0 a 100), com os dados que o MVP já coleta.
