import { afterEach, describe, expect, it, vi } from 'vitest';

const getAccessToken = vi.fn().mockResolvedValue('tk-acao');
const getAccessTokenRSC = vi.fn().mockResolvedValue('tk-pagina');
vi.mock('@logto/next/server-actions', () => ({ getAccessToken, getAccessTokenRSC }));
vi.mock('../logto', () => ({ getLogtoConfig: () => ({}) }));

const { indicadoresDaSessao, podeUsarVisao, visoesDaSessao } = await import('./cliente');
const { VisoesSalvasApi, VisoesSalvasMemoria } = await import('./visoes-salvas');

const real = { simulada: false, papeis: ['gestao_frota' as const] };

describe('cliente da visão personalizada', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('só gestão de frota e diretoria usam a visão', () => {
    expect(podeUsarVisao({ papeis: ['gestao_frota'] })).toBe(true);
    expect(podeUsarVisao({ papeis: ['diretoria'] })).toBe(true);
    expect(podeUsarVisao({ papeis: ['gestor_filial'] })).toBe(false);
    expect(podeUsarVisao({ papeis: ['admin_ti'] })).toBe(false);
    expect(podeUsarVisao(null)).toBe(false);
  });

  it('sessão simulada guarda em memória; sessão real fala com a API', () => {
    expect(visoesDaSessao({ simulada: true, papeis: ['diretoria'] }, 'pagina')).toBeInstanceOf(
      VisoesSalvasMemoria,
    );
    expect(visoesDaSessao(real, 'acao')).toBeInstanceOf(VisoesSalvasApi);
  });

  it('token: ação usa getAccessToken, página usa getAccessTokenRSC, simulada não manda', async () => {
    vi.stubEnv('LOGTO_API_RESOURCE', 'https://api.frota');
    type Chamada = (url: string, init: { headers: Record<string, string> }) => Promise<Response>;
    const resposta =
      (corpo: string): Chamada =>
      async () =>
        new Response(corpo, { status: 200, headers: { 'content-type': 'application/json' } });
    const http = vi.fn<Chamada>(resposta('[]'));
    vi.stubGlobal('fetch', http);
    await visoesDaSessao(real, 'acao').listar();
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tk-acao');
    await visoesDaSessao(real, 'pagina').listar();
    expect(http.mock.calls[1]![1].headers.authorization).toBe('Bearer tk-pagina');
    http.mockImplementation(resposta('{"linhas":[]}'));
    await indicadoresDaSessao({ simulada: true }, 'pagina').bloqueios(
      { de: '2025-01', ate: '2025-01' },
      ['mes'],
    );
    expect(http.mock.calls[2]![1].headers).toEqual({});
  });

  it('sem LOGTO_API_RESOURCE a chamada real falha', async () => {
    vi.stubEnv('LOGTO_API_RESOURCE', '');
    await expect(visoesDaSessao(real, 'acao').listar()).rejects.toThrow('LOGTO_API_RESOURCE');
  });
});
