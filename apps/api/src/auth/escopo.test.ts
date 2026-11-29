import { describe, expect, it } from 'vitest';
import { escopoDaSessao } from './escopo';
import { DESENVOLVIMENTO, SERVICO, type Autenticado } from './usuario-atual';

const F1 = '00000000-0000-4000-8000-0000000000f1';
const SERVICOS = '00000000-0000-4000-8000-0000000000d1';

const pessoa = (extra: Partial<Autenticado>): Autenticado => ({
  ...SERVICO,
  tipo: 'pessoa',
  usuarioId: '00000000-0000-4000-8000-000000000001',
  logtoId: 'sub-1',
  ...extra,
});

describe('escopoDaSessao (C4)', () => {
  it('token de serviço e AUTH_DISABLED veem tudo', () => {
    expect(escopoDaSessao(SERVICO)).toEqual({});
    expect(escopoDaSessao(DESENVOLVIMENTO)).toEqual({});
  });

  it('gestão de frota vê tudo', () => {
    expect(escopoDaSessao(pessoa({ papeis: ['gestao_frota'], filialId: F1 }))).toEqual({});
  });

  it('gestor de filial com setor: filial + setores', () => {
    expect(
      escopoDaSessao(
        pessoa({ papeis: ['gestor_filial'], filialId: F1, departamentoIds: [SERVICOS] }),
      ),
    ).toEqual({ filialIds: [F1], departamentoIds: [SERVICOS] });
  });

  it('gestor de filial sem setor: filial inteira; sem filial, nada', () => {
    expect(escopoDaSessao(pessoa({ papeis: ['gestor_filial'], filialId: F1 }))).toEqual({
      filialIds: [F1],
      departamentoIds: undefined,
    });
    expect(escopoDaSessao(pessoa({ papeis: ['gestor_filial'], filialId: null }))).toMatchObject({
      filialIds: [],
    });
  });
});
