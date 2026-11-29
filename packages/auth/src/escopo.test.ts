import { describe, expect, it } from 'vitest';
import {
  dentroDaRestricao,
  dentroDoEscopo,
  escopoDoUsuario,
  restringir,
  semRestricao,
} from './escopo';

const F1 = '00000000-0000-4000-8000-0000000000f1';
const F2 = '00000000-0000-4000-8000-0000000000f2';
const SERVICOS = '00000000-0000-4000-8000-0000000000d1';
const PECAS = '00000000-0000-4000-8000-0000000000d2';

describe('escopoDoUsuario', () => {
  it.each(['gestao_frota', 'diretoria'])('%s vê tudo', (papel) => {
    expect(escopoDoUsuario({ papeis: [papel], filialId: F1, departamentoIds: [SERVICOS] })).toEqual(
      {},
    );
  });

  it.each(['financeiro', 'admin_ti', 'prestador'])(
    'papel legado %s não abre a frota inteira (#127)',
    (papel) => {
      expect(escopoDoUsuario({ papeis: [papel], filialId: F1, departamentoIds: [] })).toEqual({
        filialIds: [F1],
      });
    },
  );

  it('gestor de filial com setores vê a filial e os setores dele', () => {
    expect(
      escopoDoUsuario({ papeis: ['gestor_filial'], filialId: F1, departamentoIds: [SERVICOS] }),
    ).toEqual({ filialIds: [F1], departamentoIds: [SERVICOS] });
  });

  it('gestor de filial sem setores vê a filial inteira', () => {
    expect(
      escopoDoUsuario({ papeis: ['gestor_filial'], filialId: F1, departamentoIds: [] }),
    ).toEqual({ filialIds: [F1], departamentoIds: undefined });
  });

  it('gestor de filial sem filial não vê nada (fail-closed)', () => {
    expect(
      escopoDoUsuario({ papeis: ['gestor_filial'], filialId: null, departamentoIds: [SERVICOS] })
        .filialIds,
    ).toEqual([]);
  });

  it('condutor vê a própria filial; sem filial, nada', () => {
    expect(escopoDoUsuario({ papeis: ['condutor'], filialId: F1, departamentoIds: [] })).toEqual({
      filialIds: [F1],
    });
    expect(escopoDoUsuario({ papeis: ['condutor'], filialId: null, departamentoIds: [] })).toEqual({
      filialIds: [],
    });
  });

  it('sem papel conhecido não vê nada', () => {
    expect(escopoDoUsuario({ papeis: [], filialId: F1, departamentoIds: [] })).toEqual({
      filialIds: [F1],
    });
    expect(escopoDoUsuario({ papeis: ['x'], filialId: null, departamentoIds: [] })).toEqual({
      filialIds: [],
    });
  });

  it('vários papéis: vale o de maior alcance', () => {
    expect(
      escopoDoUsuario({
        papeis: ['gestor_filial', 'gestao_frota'],
        filialId: F1,
        departamentoIds: [SERVICOS],
      }),
    ).toEqual({});
    expect(
      escopoDoUsuario({
        papeis: ['condutor', 'gestor_filial'],
        filialId: F1,
        departamentoIds: [SERVICOS],
      }),
    ).toEqual({ filialIds: [F1], departamentoIds: [SERVICOS] });
  });
});

describe('restringir', () => {
  const gestor = { filialIds: [F1], departamentoIds: [SERVICOS] };

  it('sem escopo e sem filtro: nada restrito', () => {
    expect(restringir({}, {})).toEqual({ incluirSemDepartamento: false, vazio: false });
  });

  it('sem escopo, o filtro pedido vale', () => {
    expect(restringir({ empresaId: 'e', filialId: F2, departamentoId: PECAS }, {})).toEqual({
      empresaIds: ['e'],
      filialIds: [F2],
      departamentoIds: [PECAS],
      incluirSemDepartamento: false,
      vazio: false,
    });
  });

  it('gestor sem filtro: a área dele, com os itens sem departamento', () => {
    expect(restringir({}, gestor)).toEqual({
      filialIds: [F1],
      departamentoIds: [SERVICOS],
      incluirSemDepartamento: true,
      vazio: false,
    });
  });

  it('gestor filtrando pelo setor dele: só o setor', () => {
    expect(restringir({ filialId: F1, departamentoId: SERVICOS }, gestor)).toMatchObject({
      filialIds: [F1],
      departamentoIds: [SERVICOS],
      incluirSemDepartamento: false,
      vazio: false,
    });
  });

  it('filtro fora do escopo: vazio', () => {
    expect(restringir({ filialId: F2 }, gestor).vazio).toBe(true);
    expect(restringir({ departamentoId: PECAS }, gestor).vazio).toBe(true);
    expect(restringir({ empresaId: 'b' }, { empresaIds: ['a'] }).vazio).toBe(true);
  });

  it('escopo com lista vazia (fail-closed): vazio', () => {
    expect(restringir({}, { filialIds: [] }).vazio).toBe(true);
  });

  it('gestor sem setores: departamento pedido passa', () => {
    expect(restringir({ departamentoId: PECAS }, { filialIds: [F1] })).toMatchObject({
      filialIds: [F1],
      departamentoIds: [PECAS],
      incluirSemDepartamento: false,
      vazio: false,
    });
  });
});

describe('dentroDoEscopo', () => {
  const gestor = { filialIds: [F1], departamentoIds: [SERVICOS] };

  it('sem restrição, tudo', () => {
    expect(dentroDoEscopo({ filialId: F2, departamentoId: PECAS }, {})).toBe(true);
  });

  it('gestor: filial e setor dele, e o que não tem departamento', () => {
    expect(dentroDoEscopo({ filialId: F1, departamentoId: SERVICOS }, gestor)).toBe(true);
    expect(dentroDoEscopo({ filialId: F1, departamentoId: null }, gestor)).toBe(true);
    expect(dentroDoEscopo({ filialId: F1, departamentoId: PECAS }, gestor)).toBe(false);
    expect(dentroDoEscopo({ filialId: F2, departamentoId: SERVICOS }, gestor)).toBe(false);
    expect(dentroDoEscopo({ filialId: null }, gestor)).toBe(false);
  });

  it('empresa', () => {
    expect(dentroDoEscopo({ empresaId: 'a' }, { empresaIds: ['a'] })).toBe(true);
    expect(dentroDoEscopo({ empresaId: null }, { empresaIds: ['a'] })).toBe(false);
  });
});

describe('dentroDaRestricao', () => {
  const area = restringir({}, { filialIds: [F1], departamentoIds: [SERVICOS] });

  it('aplica a restrição resolvida', () => {
    expect(dentroDaRestricao({ filialId: F1, departamentoId: SERVICOS }, area)).toBe(true);
    expect(dentroDaRestricao({ filialId: F1, departamentoId: null }, area)).toBe(true);
    expect(dentroDaRestricao({ filialId: F1, departamentoId: PECAS }, area)).toBe(false);
  });

  it('filtro explícito por setor tira os sem departamento; vazio tira tudo', () => {
    const soServicos = restringir({ departamentoId: SERVICOS }, { filialIds: [F1] });
    expect(dentroDaRestricao({ filialId: F1, departamentoId: null }, soServicos)).toBe(false);
    expect(dentroDaRestricao({ filialId: F1, departamentoId: SERVICOS }, soServicos)).toBe(true);
    expect(dentroDaRestricao({ filialId: F1 }, restringir({ filialId: F2 }, area))).toBe(false);
  });
});

describe('semRestricao', () => {
  it('só quando nenhuma lista está definida', () => {
    expect(semRestricao({})).toBe(true);
    expect(semRestricao({ filialIds: [F1] })).toBe(false);
    expect(semRestricao({ departamentoIds: [] })).toBe(false);
    expect(semRestricao({ empresaIds: ['a'] })).toBe(false);
  });
});
