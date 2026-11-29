import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import type { Db } from './client';
import { CENARIO_IDS } from './seed-cenario';
import { COTAS_SEED, aplicarSeedCotas } from './seed-cotas';

describe('seed de cotas (simulado)', () => {
  it('dá cota a algumas pessoas do cenário e deixa outras sem', () => {
    expect(Object.values(COTAS_SEED).sort((a, b) => a - b)).toEqual([80, 120, 200]);
    expect(COTAS_SEED[CENARIO_IDS.pessoas.maria]).toBeUndefined();
    expect(Object.values(COTAS_SEED).every((l) => l > 0)).toBe(true);
  });

  it('grava com um UPDATE só nas pessoas com cota', async () => {
    let set: Record<string, SQL> = {};
    let where: SQL | undefined;
    const tx = {
      update: vi.fn(() => ({
        set: (s: Record<string, SQL>) => {
          set = s;
          return {
            where: (w: SQL) => {
              where = w;
              return Promise.resolve();
            },
          };
        },
      })),
    };
    await aplicarSeedCotas(tx as unknown as Db);
    expect(tx.update).toHaveBeenCalledTimes(1);
    const dialeto = new PgDialect();
    const caso = dialeto.sqlToQuery(set.cotaLitrosMes!);
    expect(caso.sql).toContain('CASE');
    expect(caso.params).toEqual(expect.arrayContaining([CENARIO_IDS.pessoas.joao, 120]));
    expect(dialeto.sqlToQuery(where!).params).toHaveLength(3);
  });
});
