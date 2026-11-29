import { afterEach, describe, expect, it, vi } from 'vitest';

const getAccessToken = vi.fn().mockResolvedValue('tk-acao');
const getAccessTokenRSC = vi.fn().mockResolvedValue('tk-pagina');
vi.mock('@logto/next/server-actions', () => ({ getAccessToken, getAccessTokenRSC }));
vi.mock('../logto', () => ({ getLogtoConfig: () => ({}) }));

const { resumosDaSessao } = await import('./cliente');
const { RESPOSTA } = await import('./__fixtures__/resumos');

describe('resumosDaSessao', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('ação usa getAccessToken e página usa getAccessTokenRSC', async () => {
    const env = { LOGTO_API_RESOURCE: 'https://api.frota', API_URL: 'http://api:4000/' };
    const http = vi.fn(
      async () =>
        new Response(JSON.stringify(RESPOSTA), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', http);
    await resumosDaSessao('acao', env).listar();
    await resumosDaSessao('pagina', env).listar();
    const chamadas = http.mock.calls as unknown as [string, { headers: Record<string, string> }][];
    expect(chamadas[0]![0]).toBe('http://api:4000/agente/assinaturas');
    expect(chamadas[0]![1].headers.authorization).toBe('Bearer tk-acao');
    expect(chamadas[1]![1].headers.authorization).toBe('Bearer tk-pagina');
  });

  it('sem LOGTO_API_RESOURCE falha antes de chamar a API', async () => {
    const http = vi.fn();
    vi.stubGlobal('fetch', http);
    await expect(resumosDaSessao('pagina', {}).listar()).rejects.toThrow(/LOGTO_API_RESOURCE/);
    expect(http).not.toHaveBeenCalled();
  });
});
