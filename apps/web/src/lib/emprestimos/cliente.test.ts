import { describe, expect, it, vi } from 'vitest';
import { criarEmprestimosApi, obterEmprestimosApi } from './cliente';

describe('cliente da API de empréstimos', () => {
  it('monta o cliente com a URL e o token informados', async () => {
    const http = vi.fn().mockResolvedValue(new Response('[]', { status: 200 }));
    const api = criarEmprestimosApi(async () => 'tok', { API_URL: 'http://api/' }, http as never);
    await api.listar();
    expect(http.mock.calls[0]![0]).toBe('http://api/emprestimos');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
  });

  it('na sessão simulada vai sem token', async () => {
    vi.stubEnv('SESSAO_SIMULADA', '1');
    const http = vi.fn().mockResolvedValue(new Response('[]', { status: 200 }));
    vi.stubGlobal('fetch', http);
    await obterEmprestimosApi('pagina').listar();
    expect(http.mock.calls[0]![1].headers.authorization).toBeUndefined();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
