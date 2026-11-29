import { describe, expect, it } from 'vitest';
import { escopoDoUsuario, restringir } from './escopo';

describe('escopoDoUsuario', () => {
  it.each(['gestao_frota', 'diretoria', 'financeiro', 'admin_ti', 'prestador'])(
    '%s não tem restrição de dados',
    (papel) => {
      expect(escopoDoUsuario({ papeis: [papel], filialId: 'f1', departamentoIds: ['d1'] })).toEqual(
        {},
      );
    },
  );

  it('gestor de filial vê a filial e os setores escolhidos', () => {
    expect(
      escopoDoUsuario({ papeis: ['gestor_filial'], filialId: 'f1', departamentoIds: ['d1', 'd2'] }),
    ).toEqual({ filialIds: ['f1'], departamentoIds: ['d1', 'd2'] });
  });

  it('gestor sem setores vê a filial inteira', () => {
    const e = escopoDoUsuario({ papeis: ['gestor_filial'], filialId: 'f1', departamentoIds: [] });
    expect(e.filialIds).toEqual(['f1']);
    expect(e.departamentoIds).toBeUndefined();
  });

  it('gestor sem filial não vê nada', () => {
    expect(
      escopoDoUsuario({ papeis: ['gestor_filial'], filialId: null, departamentoIds: ['d1'] })
        .filialIds,
    ).toEqual([]);
  });

  it('condutor vê só a própria filial, sem setores', () => {
    expect(
      escopoDoUsuario({ papeis: ['condutor'], filialId: 'f1', departamentoIds: ['d1'] }),
    ).toEqual({
      filialIds: ['f1'],
    });
    expect(escopoDoUsuario({ papeis: ['condutor'] })).toEqual({ filialIds: [] });
  });

  it('vários papéis: vale o mais amplo', () => {
    expect(escopoDoUsuario({ papeis: ['condutor', 'gestor_filial'], filialId: 'f1' })).toEqual({
      filialIds: ['f1'],
      departamentoIds: undefined,
    });
    expect(escopoDoUsuario({ papeis: ['gestor_filial', 'gestao_frota'], filialId: 'f1' })).toEqual(
      {},
    );
  });

  it('sem papéis ou papel desconhecido: não vê nada (fail-closed)', () => {
    expect(escopoDoUsuario({ papeis: [], filialId: 'f1' }).filialIds).toEqual([]);
    expect(escopoDoUsuario({ papeis: ['x'] }).filialIds).toEqual([]);
  });
});

describe('restringir', () => {
  it('escopo vazio deixa passar o filtro pedido', () => {
    expect(restringir({ filialId: 'f9', departamentoId: 'd9' }, {})).toEqual({
      filialIds: ['f9'],
      departamentoIds: ['d9'],
      vazio: false,
    });
    expect(restringir({}, {})).toEqual({ vazio: false });
  });

  it('sem filtro usa o escopo e inclui registros sem setor', () => {
    expect(restringir({}, { filialIds: ['f1'], departamentoIds: ['d1'] })).toEqual({
      filialIds: ['f1'],
      departamentoIds: ['d1'],
      incluirSemDepartamento: true,
      vazio: false,
    });
  });

  it('filtro dentro do escopo vira interseção', () => {
    const r = restringir(
      { filialId: 'f1', departamentoId: 'd2' },
      { filialIds: ['f1'], departamentoIds: ['d1', 'd2'] },
    );
    expect(r).toEqual({ filialIds: ['f1'], departamentoIds: ['d2'], vazio: false });
  });

  it('filtro fora do escopo dá vazio', () => {
    expect(restringir({ filialId: 'f2' }, { filialIds: ['f1'] }).vazio).toBe(true);
    expect(restringir({ departamentoId: 'd3' }, { departamentoIds: ['d1'] }).vazio).toBe(true);
    expect(restringir({ empresaId: 'e2' }, { empresaIds: ['e1'] }).vazio).toBe(true);
  });

  it('empresa dentro do escopo passa', () => {
    expect(restringir({ empresaId: 'e1' }, { empresaIds: ['e1', 'e2'] })).toEqual({
      empresaIds: ['e1'],
      vazio: false,
    });
  });

  it('lista vazia no escopo não vê nada', () => {
    expect(restringir({}, { filialIds: [] }).vazio).toBe(true);
  });
});
