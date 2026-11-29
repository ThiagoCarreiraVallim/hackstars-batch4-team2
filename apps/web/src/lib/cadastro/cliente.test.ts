import { describe, expect, it, vi } from 'vitest';
import { criarCadastroApi, obterCadastroApi } from './cliente';

const vazio = () => new Response(JSON.stringify([]));

describe('cliente da API do cadastro', () => {
  it('usa a URL e o token informados', async () => {
    const http = vi.fn().mockResolvedValue(vazio());
    const api = criarCadastroApi(async () => 'tok', { API_URL: 'http://api/' }, http as never);
    await api.registro();
    expect(http.mock.calls[0]![0]).toBe('http://api/cadastro/registro?limite=8');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
  });

  it('na sessão simulada não pede token ao Logto', async () => {
    vi.stubEnv('SESSAO_SIMULADA', '1');
    const http = vi.fn().mockResolvedValue(vazio());
    vi.stubGlobal('fetch', http);
    await obterCadastroApi('pagina').filiais();
    expect(http.mock.calls[0]![1].headers.authorization).toBeUndefined();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
