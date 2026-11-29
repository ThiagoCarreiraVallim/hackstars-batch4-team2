import { describe, expect, it, vi } from 'vitest';
import { criarVeiculosApi, obterVeiculosApi } from './cliente';

describe('cliente da API de veículos', () => {
  it('usa a URL e o token informados', async () => {
    const http = vi.fn().mockResolvedValue(new Response('[]'));
    const api = criarVeiculosApi(async () => 'tok', { API_URL: 'http://api/' }, http as never);
    await api.departamentos();
    expect(http.mock.calls[0]![0]).toBe('http://api/departamentos');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
  });

  it('na sessão simulada não pede token ao Logto', async () => {
    vi.stubEnv('SESSAO_SIMULADA', '1');
    const http = vi.fn().mockResolvedValue(new Response('[]'));
    vi.stubGlobal('fetch', http);
    await obterVeiculosApi('acao').departamentos();
    expect(http.mock.calls[0]![1].headers.authorization).toBeUndefined();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
