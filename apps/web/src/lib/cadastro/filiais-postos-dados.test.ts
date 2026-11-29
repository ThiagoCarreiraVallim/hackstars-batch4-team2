import { describe, expect, it, vi } from 'vitest';
import { ApiError, type FiliaisPostosApi } from './filiais-postos-api';
import { carregarAba, lerAba } from './filiais-postos-dados';

describe('abas Filiais e Postos: carga', () => {
  it('lerAba cai em Filiais quando não reconhece', () => {
    expect(lerAba('postos')).toBe('postos');
    expect(lerAba('filiais')).toBe('filiais');
    expect(lerAba('x')).toBe('filiais');
    expect(lerAba(undefined)).toBe('filiais');
  });

  it('carrega cada aba e transforma erro em mensagem', async () => {
    const fns = {
      filiais: vi.fn().mockResolvedValue([]),
      empresas: vi.fn().mockResolvedValue([]),
      postos: vi.fn().mockResolvedValue([]),
    };
    const api = fns as unknown as FiliaisPostosApi;
    expect(await carregarAba(api, 'filiais')).toEqual({
      aba: 'filiais',
      filiais: [],
      empresas: [],
    });
    expect(await carregarAba(api, 'postos')).toEqual({ aba: 'postos', postos: [] });
    fns.postos.mockRejectedValueOnce(new ApiError(403, 'Sem permissão.'));
    expect(await carregarAba(api, 'postos')).toEqual({ aba: 'postos', erro: 'Sem permissão.' });
    fns.filiais.mockRejectedValueOnce(new Error('x'));
    expect(await carregarAba(api, 'filiais')).toEqual({
      aba: 'filiais',
      erro: 'Não foi possível carregar os dados.',
    });
  });
});
