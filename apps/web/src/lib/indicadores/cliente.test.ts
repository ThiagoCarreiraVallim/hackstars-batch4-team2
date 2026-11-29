import { describe, expect, it, vi } from 'vitest';
import { IndicadoresApi } from './api';
import { criarIndicadoresApi, obterIndicadoresApi } from './cliente';

describe('cliente do C3', () => {
  it('usa API_URL e o token informado', async () => {
    const http = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ empresas: [], filiais: [], departamentos: [] }),
    });
    const api = criarIndicadoresApi(async () => 'tok', { API_URL: 'http://api:4000/' }, http);
    await api.opcoes();
    expect(http.mock.calls[0]![0]).toBe('http://api:4000/indicadores/opcoes');
  });

  it('obterIndicadoresApi devolve um cliente', () => {
    expect(obterIndicadoresApi()).toBeInstanceOf(IndicadoresApi);
  });
});
