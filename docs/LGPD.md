# LGPD · checklist (R1, R6)

Dados pessoais no sistema: nome, CPF e CNH de condutores; rotas e posição (telemetria);
fotos com GPS; autoria de checklists e chamados.

| Princípio           | Como atendemos                                                                       | Status      |
| ------------------- | ------------------------------------------------------------------------------------ | ----------- |
| Finalidade          | Dados usados só para gestão operacional da frota; declarar na tela de login          | a fazer     |
| Necessidade         | Só os campos do schema; nada de documento digitalizado sem motivo                    | ok          |
| Minimização na tela | CPF/CNH mascarados por padrão (`mascararCpf`, `mascararCnh`)                         | ok (domain) |
| Acesso por perfil   | Ver CPF/CNH completos exige `dados_pessoais:ler`; rotas exigem `telemetria:ler` (R6) | ok (auth)   |
| Segurança           | OIDC (Logto), segredos em `.env`, HTTPS em produção, bucket S3 privado               | parcial     |
| Rastreabilidade     | `audit_log` append-only para alterações, importações e aprovações (R4)               | ok (db)     |
| Retenção            | Prazo configurável por tipo de dado (telemetria, fotos)                              | a fazer     |
| Direitos do titular | Exportar/anonimizar dados de um condutor sob pedido                                  | a fazer     |
| Dados de teste      | Seed 100 % simulado (`simulado = true`); nunca usar dados reais em dev               | ok          |

Antes da demo: nenhum dado real de condutor no banco, nos prints ou no vídeo.
