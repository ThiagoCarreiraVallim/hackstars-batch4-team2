import { describe, expect, it } from 'vitest';
import { createDb } from './client';
import { veiculos } from './schema';

describe('createDb', () => {
  it('cria o cliente sem conectar e gera SQL em snake_case', async () => {
    const { db, sql } = createDb('postgres://u:p@127.0.0.1:1/x', { max: 1 });
    const query = db.select({ id: veiculos.id }).from(veiculos).toSQL();
    expect(query.sql).toBe('select "id" from "veiculos"');
    const kmQuery = db.select({ km: veiculos.kmAtual }).from(veiculos).toSQL();
    expect(kmQuery.sql).toBe('select "km_atual" from "veiculos"');
    await sql.end();
  });
});
