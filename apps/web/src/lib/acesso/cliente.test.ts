import { describe, expect, it, vi } from 'vitest';
import { criarAcessosApi, obterAcessosApi } from './cliente';

describe('cliente da API de acessos', () => {
  it('usa a URL e o token informados', async () => {
    const http = vi.fn().mockResolvedValue(new Response(JSON.stringify({ nome: null })));
    const api = criarAcessosApi(async () => 'tok', { API_URL: 'http://api/' }, http as never);
    await api.me();
    expect(http.mock.calls[0]![0]).toBe('http://api/me');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
  });

  it('na sessão simulada não pede token ao Logto', async () => {
    vi.stubEnv('SESSAO_SIMULADA', '1');
    const http = vi.fn().mockResolvedValue(new Response(JSON.stringify({ nome: null })));
    vi.stubGlobal('fetch', http);
    await obterAcessosApi('pagina').me();
    expect(http.mock.calls[0]![1].headers.authorization).toBeUndefined();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
