import { afterEach, describe, expect, it, vi } from 'vitest';

const meuEscopo = vi.fn();
vi.mock('./departamentos/cliente', () => ({
  obterDepartamentosApi: () => ({ meuEscopo }),
}));
const simulada = vi.fn(() => false);
vi.mock('./sessao', () => ({ sessaoSimuladaAtiva: () => simulada() }));

const { escopoDaResposta, filtrarPorEscopo, obterEscopo } = await import('./escopo');

const itens = [
  { id: 1, filialId: 'f1', departamentoId: 'd1' },
  { id: 2, filialId: 'f1', departamentoId: 'd2' },
  { id: 3, filialId: 'f1', departamentoId: null },
  { id: 4, filialId: 'f2', departamentoId: 'd1' },
];
const ids = (l: { id: number }[]) => l.map((i) => i.id);

describe('escopo no web (C4)', () => {
  afterEach(() => vi.clearAllMocks());

  it('null da API = sem restrição', () => {
    expect(escopoDaResposta({ empresaIds: null, filialIds: null, departamentoIds: null })).toEqual(
      {},
    );
    expect(
      escopoDaResposta({ empresaIds: ['e'], filialIds: ['f1'], departamentoIds: ['d1'] }),
    ).toEqual({ empresaIds: ['e'], filialIds: ['f1'], departamentoIds: ['d1'] });
  });

  it('obterEscopo: sessão simulada sem restrição; senão /me/escopo', async () => {
    simulada.mockReturnValueOnce(true);
    expect(await obterEscopo()).toEqual({});
    expect(meuEscopo).not.toHaveBeenCalled();
    meuEscopo.mockResolvedValueOnce({
      empresaIds: null,
      filialIds: ['f1'],
      departamentoIds: null,
      filiais: [],
      departamentos: [],
    });
    expect(await obterEscopo()).toEqual({ filialIds: ['f1'] });
  });

  it('filtrarPorEscopo: identidade sem restrição', () => {
    expect(
      ids(filtrarPorEscopo(itens, {}, { filialId: 'filialId', departamentoId: 'departamentoId' })),
    ).toEqual([1, 2, 3, 4]);
  });

  it('filtrarPorEscopo: filial e setor do gestor, com os sem departamento', () => {
    const r = filtrarPorEscopo(
      itens,
      { filialIds: ['f1'], departamentoIds: ['d1'] },
      { filialId: 'filialId', departamentoId: (i) => i.departamentoId },
    );
    expect(ids(r)).toEqual([1, 3]);
  });

  it('filtrarPorEscopo: campo ausente não restringe aquele nível', () => {
    expect(ids(filtrarPorEscopo(itens, { filialIds: ['f2'] }, {}))).toEqual([1, 2, 3, 4]);
    expect(ids(filtrarPorEscopo(itens, { filialIds: [] }, { filialId: 'filialId' }))).toEqual([]);
  });
});
