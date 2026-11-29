import { describe, expect, it, vi } from 'vitest';
import { modelo, regra, regraFilial, tanque } from './__fixtures__/respostas';
import { ApiError } from './api';
import {
  POR_PAGINA_TANQUES,
  carregarTelaConfiguracoes,
  hrefTanques,
  lerAba,
  lerBuscaTanques,
  separarRegras,
} from './tela';

const apiFalsa = () => ({
  regras: vi.fn().mockResolvedValue([regraFilial(), { ...regra(), versao: 2 }, regra()]),
  tanquesVeiculos: vi.fn().mockResolvedValue({ itens: [tanque()], total: 81 }),
  modeloChecklist: vi.fn().mockResolvedValue(modelo()),
  versoesChecklist: vi.fn().mockResolvedValue([]),
});

describe('tela de /configuracoes', () => {
  it('aba e busca da URL', () => {
    expect(lerAba('checklist')).toBe('checklist');
    expect(lerAba('xpto')).toBe('regras');
    expect(lerBuscaTanques({ busca: ' abc ', pagina: '3' })).toEqual({ busca: 'abc', pagina: 3 });
    expect(lerBuscaTanques({ busca: '  ', pagina: '-1' })).toEqual({ busca: undefined, pagina: 1 });
    expect(hrefTanques('abc', 2)).toBe('/configuracoes?aba=regras&busca=abc&pagina=2');
    expect(hrefTanques(undefined, 1)).toBe('/configuracoes?aba=regras');
  });

  it('separa a geral (versão maior) das específicas', () => {
    const { geral, especificas } = separarRegras([
      regraFilial(),
      { ...regra(), versao: 9 },
      regra(),
    ]);
    expect(geral?.versao).toBe(9);
    expect(especificas.map((r) => r.escopo)).toEqual(['filial']);
    expect(separarRegras([]).geral).toBeNull();
  });

  it('carrega as três seções pela API', async () => {
    const api = apiFalsa();
    const t = await carregarTelaConfiguracoes(api, { busca: 'tst', pagina: '2' });
    expect(api.tanquesVeiculos).toHaveBeenCalledWith({
      busca: 'tst',
      pagina: 2,
      porPagina: POR_PAGINA_TANQUES,
    });
    expect(t.regras.ok && t.regras.dados.geral?.versao).toBe(4);
    expect(t.tanques.ok && t.tanques.dados).toMatchObject({ pagina: 2, paginas: 3, busca: 'tst' });
    expect(t.checklist.ok && t.checklist.dados.modelo?.versao).toBe(3);
    expect(api.versoesChecklist).toHaveBeenCalledWith('c1-semanal');
  });

  it('uma seção que falha não derruba as outras; sem modelo não busca versões', async () => {
    const api = apiFalsa();
    api.regras.mockRejectedValue(new ApiError(502, 'Não foi possível falar com a API.'));
    api.tanquesVeiculos.mockRejectedValue('?');
    api.modeloChecklist.mockResolvedValue(null);
    const t = await carregarTelaConfiguracoes(api, {});
    expect(t.regras).toEqual({ ok: false, erro: 'Não foi possível falar com a API.' });
    expect(t.tanques).toEqual({ ok: false, erro: 'Não foi possível carregar.' });
    expect(t.checklist).toEqual({ ok: true, dados: { modelo: null, versoes: [] } });
    expect(api.versoesChecklist).not.toHaveBeenCalled();
    // histórico com erro não impede editar
    const outra = apiFalsa();
    outra.versoesChecklist.mockRejectedValue(new Error('x'));
    const t2 = await carregarTelaConfiguracoes(outra, {});
    expect(t2.checklist.ok && t2.checklist.dados.versoes).toEqual([]);
  });
});
