import { describe, expect, it, vi } from 'vitest';
import { criarFiliaisPostosApi, obterFiliaisPostosApi } from './filiais-postos-cliente';

describe('cliente das abas Filiais e Postos', () => {
  it('usa a URL e o token informados', async () => {
    const http = vi.fn().mockResolvedValue(new Response('[]'));
    const api = criarFiliaisPostosApi(async () => 'tok', { API_URL: 'http://api/' }, http as never);
    await api.filiais();
    expect(http.mock.calls[0]![0]).toBe('http://api/filiais');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
  });

  it('na sessão simulada não pede token ao Logto', async () => {
    vi.stubEnv('SESSAO_SIMULADA', '1');
    const http = vi.fn().mockResolvedValue(new Response('[]'));
    vi.stubGlobal('fetch', http);
    await obterFiliaisPostosApi('pagina').empresas();
    expect(http.mock.calls[0]![1].headers.authorization).toBeUndefined();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
