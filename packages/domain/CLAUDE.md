# packages/domain · regras de negócio

Regras puras e schemas zod. Não importa outro pacote do projeto, não faz I/O e não depende de
framework; a única dependência é `zod`.

- Uma regra por arquivo em `src/regras/<nome>.ts`, teste ao lado, export em `src/index.ts`.
- O tempo entra como parâmetro (`agora: Date`). Nada de `Date.now()`, `Math.random()` ou
  `process.env` dentro da regra.
- Nomes de negócio em pt-BR sem acento (`decidirBloqueioAbastecimento`, `conciliarKm`);
  mensagens para pessoas em pt-BR com acento.
- Decisão devolve união discriminada com `motivo` legível (`{ acao: 'bloquear', motivo }`),
  para a tela explicar e uma pessoa confirmar (R10).
- Entidades e enums em `src/schemas.ts` (`as const` + `z.enum`). Mudou enum: espelhe em
  `packages/db/src/schema.ts` e gere migração; o `schema.test.ts` do db falha se divergir.
- Testes com datas fixas, sem relógio real (veja `src/regras/bloqueio-abastecimento.test.ts`).
- Cobertura mínima de 80 % (`pnpm --filter @frota/domain test` roda com `--coverage`).

Skill: `regra-dominio`.
