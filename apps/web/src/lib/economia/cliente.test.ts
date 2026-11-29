import { describe, expect, it, vi } from 'vitest';
import { RESPOSTA_ECONOMIA } from './__fixtures__/economia';
import { criarEconomiaApi, obterEconomiaApi } from './cliente';

const ok = () => new Response(JSON.stringify(RESPOSTA_ECONOMIA));

describe('cliente da API de economia', () => {
  it('usa a URL e o token informados', async () => {
    const http = vi.fn().mockResolvedValue(ok());
    const api = criarEconomiaApi(async () => 'tok', { API_URL: 'http://api/' }, http as never);
    await api.obter({ de: '2031-01', ate: '2031-02' });
    expect(http.mock.calls[0]![0]).toBe('http://api/indicadores/economia?de=2031-01&ate=2031-02');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
  });

  it('na sessão simulada não pede token ao Logto', async () => {
    vi.stubEnv('SESSAO_SIMULADA', '1');
    const http = vi.fn().mockResolvedValue(ok());
    vi.stubGlobal('fetch', http);
    await obterEconomiaApi().obter({ de: '2031-01', ate: '2031-01' });
    expect(http.mock.calls[0]![1].headers.authorization).toBeUndefined();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
