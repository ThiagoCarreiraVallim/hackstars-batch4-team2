# ADR 0002 · Backend

- **Status:** Proposto (decisão pendente do time)
- **Data:** 2026-11-28

## Contexto

O MVP precisa de: API para o PWA sincronizar checklists offline (F03/R8), webhook do WhatsApp
(F08), chamadas ao Prime (F02/F04), importação de CSV (F02), geração de PDF do fechamento (F05)
e uma rotina periódica que verifica checklists vencidos (F04). Toda regra de negócio já está
em pacotes sem framework (`domain`, `integrations`, `auth`, `db`); o backend só faz HTTP,
autenticação e agendamento.

## Opções

| Opção                                             | Prós                                                                     | Contras                                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| **A. Next.js Route Handlers** (BFF no `apps/web`) | zero serviço novo; mesma sessão Logto; um deploy; mais rápido de começar | jobs longos e cron ficam limitados ao runtime do Next; API acoplada ao app web |
| **B. Hono** (`apps/api`, Node)                    | leve, TypeScript, roda em Node/Bun/edge; cliente tipado (RPC)            | mais um serviço, CORS e deploy; time precisa aprender se não conhece           |
| **C. Fastify** (`apps/api`, Node)                 | maduro, rápido, ecossistema grande (multipart, schedule, swagger)        | mesmo custo de serviço extra que B, mais configuração                          |
| **D. NestJS**                                     | estrutura e DI prontas                                                   | muito boilerplate para 48 h                                                    |
| **E. FastAPI (Python)**                           | bom para IA/PDF                                                          | não reaproveita os pacotes TypeScript; duas linguagens                         |

## Recomendação

**A agora, B se precisar.** Começar com Route Handlers no `apps/web` (`app/api/...`), cada um
chamando os pacotes. A verificação de token usa `createLogtoTokenVerifier` de `@frota/auth`,
que funciona em qualquer servidor. Se surgir job longo ou webhook que não cabe no Next, criar
`apps/api` com Hono e mover os handlers. Como a lógica está nos pacotes, só a camada HTTP muda.

## Para decidir

- Quem cuida de back/integrações (PLANNING §9) conhece Hono ou Fastify?
- Onde roda a demo (Vercel, VM, local)? Cron e processos longos dependem disso.
