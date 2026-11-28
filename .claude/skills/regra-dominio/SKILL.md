---
name: regra-dominio
description: Cria ou altera regra de negócio pura ou schema zod em packages/domain (consumo, km por litro, vencimentos, conciliação de km, decisões de bloqueio, mascaramento LGPD), sempre com teste Vitest e cobertura mínima de 80 %. Use quando a lógica não depende de banco, rede nem tela.
---

# Regra de negócio em `packages/domain`

## Onde e como

- `src/regras/<nome-em-kebab>.ts` + `src/regras/<nome-em-kebab>.test.ts`; exporte em
  `src/index.ts`.
- Nome de negócio em pt-BR sem acento: `calcularConsumoMedio`, `decidirAlertaConsumo`.
- Nomes em inglês: app, pacote e pasta nova (`apps/agent`, `packages/integrations`); kebab-case no monorepo, snake_case em pacote Python. Funções, textos de tela e regras de negócio seguem em pt-BR. (`src/regras/` é legado e continua.)
- Entrada explícita, inclusive o tempo (`agora: Date`) e a política com padrão exportado
  (ex.: `POLITICA_CHECKLIST_PADRAO`). Sem I/O, `Date.now()`, `Math.random()` ou `process.env`.
- Não importe outros pacotes do projeto; só `zod`.
- Decisão = união discriminada com `motivo` legível em pt-BR, para a tela explicar e uma
  pessoa confirmar (R10):

```ts
export type DecisaoConsumo =
  | { acao: 'alertar'; motivo: string; desvioPercentual: number }
  | { acao: 'nenhuma'; motivo: string };
```

- Dado que vem de fora entra por schema zod em `src/schemas.ts` (enum = `as const` +
  `z.enum`).

## Teste

```ts
import { describe, expect, it } from 'vitest';
import { decidirAlertaConsumo } from './alerta-consumo';

const dia = (iso: string) => new Date(`${iso}T12:00:00.000Z`);

describe('F11 · alerta de consumo', () => {
  it('alerta quando o km/L cai mais que a tolerância', () => {
    const decisao = decidirAlertaConsumo({
      kmPorLitro: 6,
      referencia: 8,
      agora: dia('2026-01-10'),
    });
    expect(decisao).toMatchObject({ acao: 'alertar' });
  });
});
```

- Um `describe` por regra, com o ID da feature. Cubra borda: vazio, nulo, limite exato,
  negativo, sem histórico.
- `pnpm --filter @frota/domain test`: cobertura mínima de 80 % de linhas e funções e 75 % de
  branches.

## Enum novo ou alterado

Espelhe em `packages/db/src/schema.ts` e gere migração (skill `schema-banco`). O teste de
paridade do db quebra se você esquecer.
