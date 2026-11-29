import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import type { Db } from './client';
import { CENARIO_IDS } from './seed-cenario';
import { CRLV_SEED, VINCULOS_EXTRAS_SEED, aplicarSeedVeiculosFicha } from './seed-veiculos-ficha';

describe('seed da ficha do veículo (simulado)', () => {
  it('vínculos extras e CRLV são do cenário e simulados', () => {
    expect(VINCULOS_EXTRAS_SEED.map((v) => v.veiculoId)).toEqual([
      CENARIO_IDS.veiculos.hilux,
      CENARIO_IDS.veiculos.polo,
    ]);
    expect(CRLV_SEED).toMatchObject({ tipo: 'crlv', simulado: true });
  });

  it('principal a partir de veiculos.condutor_id + extras + CRLV, tudo idempotente', async () => {
    let executado: SQL | undefined;
    const inseridos: unknown[] = [];
    const conflito = vi.fn().mockResolvedValue(undefined);
    const tx = {
      execute: vi.fn((s: SQL) => {
        executado = s;
        return Promise.resolve();
      }),
      insert: vi.fn(() => ({
        values: (v: unknown) => {
          inseridos.push(v);
          return { onConflictDoNothing: conflito };
        },
      })),
    };
    await aplicarSeedVeiculosFicha(tx as unknown as Db);
    const texto = new PgDialect().sqlToQuery(executado!).sql;
    expect(texto).toContain('INSERT INTO "veiculo_condutores"');
    expect(texto).toContain('ON CONFLICT DO NOTHING');
    expect(conflito).toHaveBeenCalledTimes(2);
    expect(inseridos[0]).toEqual(
      VINCULOS_EXTRAS_SEED.map((v) =>
        expect.objectContaining({ ...v, principal: false, simulado: true }),
      ),
    );
    expect(inseridos[1]).toBe(CRLV_SEED);
  });
});
