import { veiculos } from '@frota/db';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import { condicaoEscopo, dentroDoEscopo, restricaoDaSessao } from './escopo-sql';

const dialeto = new PgDialect();
const sqlDe = (c: ReturnType<typeof condicaoEscopo>) => dialeto.sqlToQuery(c!);
const colunas = {
  empresaId: veiculos.empresaId,
  filialId: veiculos.filialId,
  departamentoId: veiculos.departamentoId,
};

const gestor = (departamentoIds: string[], filialId: string | null = 'f1'): Autenticado => ({
  tipo: 'pessoa',
  usuarioId: 'u1',
  logtoId: 'sub-gil',
  nome: null,
  email: null,
  papel: 'gestor_filial',
  papeis: ['gestor_filial'],
  escopos: [],
  condutorId: null,
  filialId,
  departamentoIds,
});

describe('restricaoDaSessao', () => {
  it('serviço não restringe; gestor restringe filial e setores', () => {
    expect(restricaoDaSessao({}, SERVICO)).toEqual({ vazio: false });
    expect(restricaoDaSessao({}, gestor(['d1']))).toEqual({
      filialIds: ['f1'],
      departamentoIds: ['d1'],
      incluirSemDepartamento: true,
      vazio: false,
    });
    expect(restricaoDaSessao({ filialId: 'f2' }, gestor(['d1'])).vazio).toBe(true);
  });
});

describe('condicaoEscopo', () => {
  it('sem restrição não gera condição', () => {
    expect(condicaoEscopo(undefined, colunas)).toBeUndefined();
    expect(condicaoEscopo({ vazio: false }, colunas)).toBeUndefined();
  });

  it('vazio vira false', () => {
    expect(sqlDe(condicaoEscopo({ vazio: true }, colunas)).sql).toBe('false');
  });

  it('filial e setores, com registros sem setor', () => {
    const q = sqlDe(
      condicaoEscopo(
        {
          filialIds: ['f1'],
          departamentoIds: ['d1', 'd2'],
          incluirSemDepartamento: true,
          vazio: false,
        },
        colunas,
      ),
    );
    expect(q.sql).toMatch(/"filialId" in \(\$1\)/);
    expect(q.sql).toMatch(/"departamentoId" in \(\$2, \$3\) or .*"departamentoId" is null/);
    expect(q.params).toEqual(['f1', 'd1', 'd2']);
  });

  it('setor escolhido no filtro não inclui registros sem setor', () => {
    const q = sqlDe(condicaoEscopo({ departamentoIds: ['d1'], vazio: false }, colunas));
    expect(q.sql).not.toMatch(/is null/);
  });

  it('empresa entra quando a tabela tem a coluna', () => {
    const q = sqlDe(condicaoEscopo({ empresaIds: ['e1'], vazio: false }, colunas));
    expect(q.sql).toMatch(/"empresaId" in/);
  });

  it('exige a coluna da dimensão restringida (nunca deixa passar tudo)', () => {
    expect(() => condicaoEscopo({ filialIds: ['f1'], vazio: false }, {})).toThrow(/filial/);
    expect(() => condicaoEscopo({ empresaIds: ['e1'], vazio: false }, {})).toThrow(/empresa/);
    expect(() => condicaoEscopo({ departamentoIds: ['d1'], vazio: false }, {})).toThrow(
      /departamento/,
    );
  });
});

describe('dentroDoEscopo', () => {
  const restricao = {
    filialIds: ['f1'],
    departamentoIds: ['d1'],
    incluirSemDepartamento: true as const,
    vazio: false,
  };

  it('sem restrição, tudo passa; vazio nada passa', () => {
    expect(dentroDoEscopo(undefined, { filialId: 'x' })).toBe(true);
    expect(dentroDoEscopo({ vazio: true }, { filialId: 'x' })).toBe(false);
  });

  it('confere filial, setor e registro sem setor', () => {
    expect(dentroDoEscopo(restricao, { filialId: 'f1', departamentoId: 'd1' })).toBe(true);
    expect(dentroDoEscopo(restricao, { filialId: 'f1', departamentoId: null })).toBe(true);
    expect(dentroDoEscopo(restricao, { filialId: 'f1', departamentoId: 'd2' })).toBe(false);
    expect(dentroDoEscopo(restricao, { filialId: 'f2', departamentoId: 'd1' })).toBe(false);
    expect(
      dentroDoEscopo({ ...restricao, incluirSemDepartamento: undefined }, { filialId: 'f1' }),
    ).toBe(false);
    expect(dentroDoEscopo({ empresaIds: ['e1'], vazio: false }, { empresaId: 'e2' })).toBe(false);
    expect(dentroDoEscopo({ empresaIds: ['e1'], vazio: false }, { empresaId: 'e1' })).toBe(true);
    expect(dentroDoEscopo({ filialIds: ['f1'], vazio: false }, { filialId: 'f1' })).toBe(true);
  });
});
