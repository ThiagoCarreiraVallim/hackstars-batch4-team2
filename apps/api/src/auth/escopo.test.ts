import { describe, expect, it } from 'vitest';
import { escopoDaSessao } from './escopo';
import { DESENVOLVIMENTO, SERVICO, type Autenticado } from './usuario-atual';

const pessoa = (papeis: string[], extra: Partial<Autenticado> = {}): Autenticado => ({
  tipo: 'pessoa',
  usuarioId: 'u1',
  logtoId: 'sub-1',
  nome: 'Teste',
  email: null,
  papel: null,
  papeis,
  escopos: [],
  condutorId: null,
  filialId: 'f1',
  departamentoIds: [],
  ...extra,
});

describe('escopoDaSessao', () => {
  it('token de serviço e AUTH_DISABLED não têm restrição', () => {
    expect(escopoDaSessao(SERVICO)).toEqual({});
    expect(escopoDaSessao(DESENVOLVIMENTO)).toEqual({});
  });

  it('gestão de frota e diretoria veem tudo', () => {
    expect(escopoDaSessao(pessoa(['gestao_frota']))).toEqual({});
    expect(escopoDaSessao(pessoa(['diretoria']))).toEqual({});
  });

  it('gestor de filial com setores: filial e setores', () => {
    expect(escopoDaSessao(pessoa(['gestor_filial'], { departamentoIds: ['d1'] }))).toEqual({
      filialIds: ['f1'],
      departamentoIds: ['d1'],
    });
  });

  it('gestor de filial sem setores: a filial inteira', () => {
    const e = escopoDaSessao(pessoa(['gestor_filial']));
    expect(e.filialIds).toEqual(['f1']);
    expect(e.departamentoIds).toBeUndefined();
  });

  it('gestor sem filial não vê nada', () => {
    expect(escopoDaSessao(pessoa(['gestor_filial'], { filialId: null })).filialIds).toEqual([]);
  });
});
