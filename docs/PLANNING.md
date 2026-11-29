# Planejamento — HackaLucas · Gestão Simplificada de Frota Veicular

> Slogan do desafio: **"Uma frota, uma visão, decisões no tempo certo."**
> Fonte: [`docs/HackaLucas - Amazônia Máquinas.md`](./HackaLucas%20-%20Amazônia%20Máquinas.md)
> Janela de entrega: **48 horas**.

Este documento é a referência única do time. Cada funcionalidade tem um ID estável (`F01`…`F13`) usado no código, nas issues, nos commits e no artboard de design.

---

## 1. Resumo do desafio

- ~**130 veículos**, **20 filiais** em Mato Grosso; frota própria + locada (**Localiza**, **Transamérica**).
- Dados fragmentados: **Prime** (abastecimento, *tem API*), **Mobi7** e **SigaSul** (rastreamento, *sem API*), portais das locadoras, Excel, PDF, checklist A4, fotos soltas e WhatsApp.
- Dor principal: **fechamento mensal** leva 2–3 h (até 2 dias); checklist em papel; histórico de manutenção disperso; atendimentos invisíveis no WhatsApp.

## 2. Critérios de "problema resolvido" (seção 7 do desafio)

| ID | Critério | Como atendemos |
|----|----------|----------------|
| C1 | **Visão por veículo** (filial, depto, condutor, contrato, situação, histórico) | F01 Ficha 360° |
| C2 | **Uso de dados**: integrar/simular ≥ 1 fonte + importação sem API | F02 Prime (API/mock) + importador CSV Mobi7/SigaSul |
| C3 | **Registro operacional** com histórico consultável | F03 Checklist, F08 Chamados, F09 Manutenção, F10 Multas |
| C4 | **Informação gerencial** para gestores e diretoria | F11 Painel gerencial |
| C5 | **Ganho demonstrável** (antes × depois) | F05 Fechamento mensal + tela Antes × Depois (§6) |

## 3. Requisitos não funcionais obrigatórios (seção 14)

| ID | Requisito | Decisão |
|----|-----------|---------|
| R1 | LGPD | Mascaramento de CPF/CNH, finalidade declarada, retenção configurável |
| R2 | Acesso por perfil | **Logto** auto-hospedado (RBAC) — perfis em §5 |
| R3 | Segurança | OIDC, HTTPS, segredos só em `.env`, storage protegido |
| R4 | Auditoria | Tabela `audit_log` append-only para alterações, importações, aprovações |
| R5 | Integridade de evidências | Hash SHA-256 + data + GPS + responsável em cada foto |
| R6 | Telemetria com finalidade | Rotas visíveis só para perfis autorizados |
| R7 | Integração segura | Validação (zod) de API/arquivos antes de gravar; prévia de erros |
| R8 | Campo / conectividade | PWA **offline-first** com fila de sincronização |
| R9 | Usabilidade | Formulários curtos, mobile-first, alvo de toque ≥ 44 px |
| R10 | Supervisão humana | Toda sugestão de IA/alerta exige confirmação de pessoa autorizada |

## 4. Funcionalidades

### Núcleo (cumpre os critérios)

- **F01 · Ficha 360° do veículo** — uma página por placa: contrato, filial, condutor, consumo, km, custos, checklists, manutenções, multas, chamados em **linha do tempo**. Cada dado com *selo de origem e atualidade* ("Prime · há 2 h").
- **F02 · Camada de integração agnóstica** — conector **Prime API** (real ou mock) + **importador CSV/Excel** com mapeamento de colunas por fornecedor (Mobi7, SigaSul). Troca de rastreador = troca de adaptador. Validação com prévia de linhas inválidas.
- **F03 · Checklist digital PWA (offline)** — ~2 min: fotos guiadas (frente, traseira, laterais, painel/hodômetro, pneus, para-brisa), km, itens OK/NOK, assinatura. Hash SHA-256 + GPS. Comparação lado a lado com a inspeção anterior.

### Diferenciais

- **F04 · Checklist atrasado → bloqueio de abastecimento no Prime** — se o checklist semanal venceu, a API do Prime bloqueia o veículo; ao concluir, libera automaticamente.
- **F05 · Fechamento mensal em 1 clique** — upload/coleta de faturas, NF e relatórios; IA extrai fornecedor, filial, valor, competência; conferência de totais; **pacote PDF por filial** com índice + assinatura + log. Meta: 2–3 h → ~10 min.
- **F06 · Conciliação de km** — abastecido (Prime) × rastreado (Mobi7/SigaSul) × faturado (OS). Destaca desvios por veículo/OS.
- **F07 · Linha do tempo de danos + Dossiê de devolução** — IA compara fotos entre checklists e sugere "possível novo dano" (humano confirma). Botão gera dossiê para contestar cobrança da locadora.

### Complementares

- **F08 · Chamados via WhatsApp** — mensagem/formulário vira chamado com categoria, prioridade, SLA e responsável; fila visível + métricas.
- **F09 · Manutenção & pneus** — faturas Localiza viram registros estruturados; contador da **franquia de pneus**.
- **F10 · Multas & documentos** — importação de multas, condutor sugerido (placa + horário × rastreador), alertas de prazo, IPVA/CRLV.
- **F11 · Painel gerencial + resumo automático** — consumo, km/L, R$/km, % checklist em dia, chamados, multas; filtros por filial/depto/período; resumo semanal à diretoria.
- **F12 · Copiloto em linguagem natural** — "Quais veículos de Sinop estão com consumo fora do padrão?".
- **F13 · Ranking de conformidade por filial** — gamificação leve para padronizar as 20 unidades.

## 5. Perfis (RBAC no Logto)

Quatro níveis de acesso (issue #127). A matriz função × nível é a da issue e mora em
`packages/auth/src/matriz.ts` (teste tabelado em `matriz.test.ts`).

| Nível (tela) | Papel (`role`) | O que enxerga |
|--------------|----------------|---------------|
| Operacional | `condutor` | Só os seus veículos |
| Gestor de departamento | `gestor_filial` | Só o seu departamento (preso à filial e ao setor) |
| Gestor de frota | `gestao_frota` | Tudo, inclusive usuários, Logto e integrações |
| Diretoria | `diretoria` | Tudo, em resumo; vê, aprova e reabre o fechamento |

Os papéis `financeiro`, `prestador` e `admin_ti` deixaram de existir: `admin_ti` virou
`gestao_frota`, `financeiro` virou `diretoria` e `prestador` foi removido (migração 0027 do
banco e `pnpm logto:migrar-papeis`).

## 6. Ganho demonstrável — Antes × Depois

| Indicador | Hoje | Com a solução |
|-----------|------|---------------|
| Tempo do pacote mensal | 2–3 h (até 2 dias) | ~10 min |
| Etapas do fechamento | ~8 | 3 (enviar → revisar → aprovar) |
| % veículos com checklist em dia | desconhecido | > 90 % (com bloqueio F04) |
| Tempo ocorrência → registro | dias (WhatsApp) | minutos (F08) |
| % dados consolidados automaticamente | ~0 % | exibido no painel |
| Manutenções com histórico completo | parcial | 100 % das importadas |

## 7. Escopo do MVP (48 h)

> **Atualização 28/11:** o quadro abaixo é o plano original. O escopo atual do MVP (Must, Should e Evolução) está em [VALIDACAO-CLIENTE.md §3.1](./VALIDACAO-CLIENTE.md). Funcionalidades novas: M0, F14, F15, F16 e F17.

| Prioridade | Itens |
|------------|-------|
| **Must** | F01, F02, F03, F04, F05, F11 + tela Antes × Depois |
| **Should** | F06, F08 |
| **Could** | F07, F09, F10, F12, F13 |

## 8. Arquitetura

```
[PWA Condutor]   [Web Gestor/Diretoria]   [WhatsApp]
        \               |                   /
         ────────  Backend/API  ─────────────
         |  Auth: Logto (OIDC, RBAC)        |
         |  Auditoria append-only           |
         ────────────────────────────────────
          |              |              |
   Conectores      Importadores     Serviços IA
   Prime API       CSV Mobi7/SigaSul  Extração PDF, fotos, copiloto
          \              |              /
       Postgres  +  Storage de fotos/PDFs (com hash)
```

### Stack

| Camada | Escolha | Status |
|--------|---------|--------|
| Banco | **PostgreSQL** | ✅ definido |
| Front | **Next.js** (App Router) + Tailwind | ✅ definido |
| Auth | **Logto** auto-hospedado (OIDC + RBAC) | ✅ definido |
| Backend | — | NestJS 11 em `apps/api` ([ADR 0005](./adr/0005-backend-nestjs.md)); regras de negócio seguem em pacotes agnósticos |
| Storage de evidências | compatível com S3 (ex.: MinIO local) | proposta |

## 9. Cronograma (48 h)

| Bloco | Horas | Entregas |
|-------|-------|----------|
| 0 · Fundação | 0–4 | Monorepo, CI, Logto, seed de dados (130 veículos / 20 filiais) |
| 1 · Núcleo | 4–20 | F01, F02, F03 |
| 2 · Diferenciais | 20–34 | F04, F05, F11 |
| 3 · Extras | 34–42 | F06, F08 (+ Could se sobrar) |
| 4 · Entrega | 42–48 | Polimento, roteiro de demo, pitch, vídeo de backup |

**Papéis sugeridos:** Front mobile (F03/F04) · Front web (F01/F11) · Back/integrações (F02/F05/F06) · Dados/IA/pitch.

## 10. Riscos e perguntas em aberto

- **API Prime**: confirmar documentação/sandbox; senão, mock com o mesmo contrato.
- **Rastreadores sem API**: importador CSV cobre e vira argumento de arquitetura.
- **LGPD/telemetria**: demonstrar mascaramento, finalidade e trilha de auditoria.
- **Conectividade rural**: offline real no PWA, mesmo que simples.
- Pedir à empresa exemplos anonimizados: export Mobi7/SigaSul, fatura Localiza, checklist A4.
