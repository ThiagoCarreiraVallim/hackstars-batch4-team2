import { describe, expect, it } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import { veiculos } from '@frota/db';
import {
  condicaoDepartamento,
  filtrosRecorteSchema,
  listarMeses,
  periodoAnterior,
  recorteDoMes,
  resolverRecorte,
} from './recorte';

const AGORA = new Date('2026-11-28T15:00:00Z');
const E1 = 'e1000000-0000-4000-8000-000000000001';
const E2 = 'e2000000-0000-4000-8000-000000000002';
const F1 = 'f1000000-0000-4000-8000-000000000001';
const F2 = 'f2000000-0000-4000-8000-000000000002';

describe('filtrosRecorteSchema', () => {
  it('meses AAAA-MM, empresa em lista e período válido', () => {
    const f = filtrosRecorteSchema.parse({ de: '2026-09', ate: '2026-11', empresa: `${E1},${E2}` });
    expect(f.de).toEqual(new Date('2026-09-01T00:00:00Z'));
    expect(f.empresa).toEqual([E1, E2]);
    expect(filtrosRecorteSchema.safeParse({ de: '2026-12', ate: '2026-11' }).success).toBe(false);
    expect(filtrosRecorteSchema.safeParse({ de: '2024-01', ate: '2026-11' }).success).toBe(false);
    expect(filtrosRecorteSchema.safeParse({ empresa: 'x' }).success).toBe(false);
  });
});

describe('departamento do escopo (C4)', () => {
  const D1 = 'd1000000-0000-4000-8000-000000000001';
  const sql = (r: ReturnType<typeof resolverRecorte>) => {
    const c = condicaoDepartamento(r, veiculos.departamentoId);
    return c ? new PgDialect().sqlToQuery(c).sql : undefined;
  };

  it('setores da sessão incluem o sem departamento; filtro explícito não', () => {
    const sessao = resolverRecorte({}, { departamentoIds: [D1] }, AGORA);
    expect(sessao.incluirSemDepartamento).toBe(true);
    expect(sql(sessao)).toMatch(/in \(\$1\) or .* is null/);
    const filtro = resolverRecorte({ departamento: D1 }, { departamentoIds: [D1] }, AGORA);
    expect(filtro.incluirSemDepartamento).toBe(false);
    expect(sql(filtro)).not.toMatch(/is null/);
    expect(sql(resolverRecorte({}, {}, AGORA))).toBeUndefined();
  });
});

describe('resolverRecorte', () => {
  it('padrão: mês atual em MT, período em instantes de MT', () => {
    const r = resolverRecorte({}, {}, AGORA);
    expect(r.meses).toEqual([new Date('2026-11-01T00:00:00Z')]);
    expect(r.inicio).toEqual(new Date('2026-11-01T04:00:00Z'));
    expect(r.fim).toEqual(new Date('2026-12-01T04:00:00Z'));
    expect(r.vazio).toBe(false);
  });

  it('só "de" no futuro vira um mês; período maior que 24 meses falha', () => {
    const futuro = new Date('2027-02-01T00:00:00Z');
    expect(resolverRecorte({ de: futuro }, {}, AGORA).meses).toEqual([futuro]);
    expect(() => resolverRecorte({ de: new Date('2020-01-01T00:00:00Z') }, {}, AGORA)).toThrow(
      RangeError,
    );
  });

  it('cruza o filtro com o escopo (C4): fora do escopo = vazio', () => {
    expect(resolverRecorte({ filialId: F1 }, { filialIds: [F1, F2] }, AGORA)).toMatchObject({
      filialIds: [F1],
      vazio: false,
    });
    expect(resolverRecorte({}, { filialIds: [F2] }, AGORA).filialIds).toEqual([F2]);
    expect(resolverRecorte({ filialId: F1 }, { filialIds: [F2] }, AGORA).vazio).toBe(true);
    expect(resolverRecorte({}, { filialIds: [] }, AGORA).vazio).toBe(true);
    expect(resolverRecorte({ empresa: [E1] }, {}, AGORA).empresaIds).toEqual([E1]);
  });

  it('período anterior e recorte de um mês', () => {
    const r = resolverRecorte(
      { de: new Date('2026-09-01T00:00:00Z'), ate: new Date('2026-11-01T00:00:00Z') },
      {},
      AGORA,
    );
    const ant = periodoAnterior(r);
    expect(ant.meses.map((m) => m.toISOString().slice(0, 7))).toEqual([
      '2026-06',
      '2026-07',
      '2026-08',
    ]);
    expect(ant.fim).toEqual(r.inicio);
    expect(recorteDoMes(r, r.meses[1]!)).toMatchObject({
      inicio: new Date('2026-10-01T04:00:00Z'),
      fim: new Date('2026-11-01T04:00:00Z'),
    });
    expect(listarMeses(r.meses[1]!, r.meses[0]!)).toEqual([]);
  });
});
