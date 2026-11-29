import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import type { Db } from './client';
import { SQL_SETOR_PESSOAS_SEED, aplicarSeedEscopo } from './seed-escopo';

describe('seed do escopo (setor das pessoas simuladas)', () => {
  it('copia o departamento do veículo fixo só quando é único e a pessoa não tem setor', () => {
    const texto = new PgDialect().sqlToQuery(SQL_SETOR_PESSOAS_SEED).sql;
    expect(texto).toContain('count(DISTINCT departamento_id) = 1');
    expect(texto).toContain('c.departamento_id IS NULL');
    expect(texto).toContain('c.simulado');
    expect(texto).not.toMatch(/usuario_departamentos/);
  });

  it('roda um UPDATE só', async () => {
    const executados: SQL[] = [];
    const tx = { execute: vi.fn((q: SQL) => (executados.push(q), Promise.resolve())) };
    await aplicarSeedEscopo(tx as unknown as Db);
    expect(tx.execute).toHaveBeenCalledTimes(1);
    expect(executados[0]).toBe(SQL_SETOR_PESSOAS_SEED);
  });
});
