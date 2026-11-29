import { afterEach, describe, expect, it, vi } from 'vitest';

const getAccessToken = vi.fn().mockResolvedValue('tok-acao');
const getAccessTokenRSC = vi.fn().mockResolvedValue('tok-pagina');
vi.mock('@logto/next/server-actions', () => ({ getAccessToken, getAccessTokenRSC }));
vi.mock('../logto', () => ({ getLogtoConfig: () => ({}) }));
const sessaoSimuladaAtiva = vi.fn(() => false);
vi.mock('../sessao', () => ({ sessaoSimuladaAtiva }));

const { criarOperacaoApi, obterOperacaoApi } = await import('./cliente');

const ok = () => vi.fn().mockImplementation(async () => new Response('[]', { status: 200 }));

describe('cliente da API de operação', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('monta o cliente com a URL da API e o token informado', async () => {
    const http = ok();
    const api = criarOperacaoApi(async () => 'tok', { API_URL: 'http://api:4000/' }, http as never);
    await api.filiais();
    expect(http.mock.calls[0]![0]).toBe('http://api:4000/filiais');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
  });

  it('pega o token do Logto conforme o contexto; sessão simulada vai sem token', async () => {
    vi.stubEnv('LOGTO_API_RESOURCE', 'https://api.frota');
    const http = ok();
    vi.stubGlobal('fetch', http);
    await obterOperacaoApi('pagina').filiais();
    await obterOperacaoApi('acao').filiais();
    expect(http.mock.calls.map((c) => c[1].headers.authorization)).toEqual([
      'Bearer tok-pagina',
      'Bearer tok-acao',
    ]);
    sessaoSimuladaAtiva.mockReturnValueOnce(true);
    await obterOperacaoApi('pagina').filiais();
    expect(http.mock.calls[2]![1].headers.authorization).toBeUndefined();
  });

  it('sem LOGTO_API_RESOURCE, falha com a instrução', async () => {
    vi.stubEnv('LOGTO_API_RESOURCE', '');
    await expect(obterOperacaoApi('pagina').filiais()).rejects.toThrow(/LOGTO_API_RESOURCE/);
  });
});
