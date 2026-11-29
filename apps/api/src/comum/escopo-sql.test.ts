import { restringir } from '@frota/auth';
import { veiculos } from '@frota/db';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { SEM_RESTRICAO, condicaoDeArea } from './escopo-sql';

const F1 = '00000000-0000-4000-8000-0000000000f1';
const D1 = '00000000-0000-4000-8000-0000000000d1';
const colunas = {
  empresaId: veiculos.empresaId,
  filialId: veiculos.filialId,
  departamentoId: veiculos.departamentoId,
};
const dialeto = new PgDialect({ casing: 'snake_case' });
const texto = (s: SQL | undefined) => (s ? dialeto.sqlToQuery(s) : undefined);

describe('condicaoDeArea', () => {
  it('sem restrição: nenhuma condição', () => {
    expect(condicaoDeArea(SEM_RESTRICAO, colunas)).toBeUndefined();
  });

  it('vazio: false', () => {
    expect(texto(condicaoDeArea(restringir({}, { filialIds: [] }), colunas))?.sql).toBe('false');
  });

  it('gestor com setor: filial e (setor ou sem departamento)', () => {
    const q = texto(
      condicaoDeArea(restringir({}, { filialIds: [F1], departamentoIds: [D1] }), colunas),
    )!;
    expect(q.sql).toContain('"filial_id" in');
    expect(q.sql).toContain('"departamento_id" in');
    expect(q.sql).toContain('"departamento_id" is null');
    expect(q.params).toEqual([F1, D1]);
  });

  it('filtro explícito por setor: sem o is null; empresa entra quando pedida', () => {
    const q = texto(
      condicaoDeArea(restringir({ empresaId: 'e', departamentoId: D1 }, {}), colunas),
    )!;
    expect(q.sql).not.toContain('is null');
    expect(q.sql).toContain('"empresa_id" in');
  });

  it('coluna ausente: o nível não se aplica', () => {
    const r = restringir({}, { filialIds: [F1], departamentoIds: [D1] });
    const q = texto(condicaoDeArea(r, { filialId: veiculos.filialId }))!;
    expect(q.sql).not.toContain('departamento_id');
  });
});
