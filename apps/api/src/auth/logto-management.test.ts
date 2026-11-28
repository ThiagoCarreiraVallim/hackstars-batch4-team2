import { describe, expect, it, vi } from 'vitest';
import { configTeste } from '../__fixtures__/config';
import { LogtoManagement } from './logto-management';

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const comM2M = () =>
  configTeste({
    LOGTO_M2M_APP_ID: 'app',
    LOGTO_M2M_APP_SECRET: 'segredo',
    LOGTO_ENDPOINT_INTERNO: 'http://logto:3001',
  });

describe('LogtoManagement', () => {
  it('sem credenciais não está configurado', async () => {
    const m = new LogtoManagement(configTeste(), vi.fn());
    expect(m.configurado).toBe(false);
    await expect(m.listarUsuarios()).rejects.toThrow(/M2M/);
  });

  it('pega o token uma vez, pagina usuários e lê papéis', async () => {
    const pagina1 = Array.from({ length: 100 }, (_, i) => ({ id: `u${i}` }));
    const fetchFn = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.endsWith('/oidc/token')) return json({ access_token: 'tk', expires_in: 3600 });
      if (u.includes('page=1')) return json(pagina1);
      if (u.includes('page=2')) return json([{ id: 'u100' }]);
      if (u.endsWith('/users/u1/roles')) return json([{ name: 'gestao_frota' }]);
      return json({}, 404);
    });
    const m = new LogtoManagement(comM2M(), fetchFn as typeof fetch);

    expect(await m.listarUsuarios()).toHaveLength(101);
    expect(await m.papeisDoUsuario('u1')).toEqual(['gestao_frota']);
    const chamadasToken = fetchFn.mock.calls.filter(([u]) => String(u).endsWith('/oidc/token'));
    expect(chamadasToken).toHaveLength(1);
    expect(String(fetchFn.mock.calls[0]![0])).toBe('http://logto:3001/oidc/token');
  });

  it('propaga erro HTTP', async () => {
    const fetchFn = vi.fn(async (url: string | URL | Request) =>
      String(url).endsWith('/oidc/token') ? json({ access_token: 'tk' }) : json({}, 500),
    );
    const m = new LogtoManagement(comM2M(), fetchFn as typeof fetch);
    await expect(m.usuario('x')).rejects.toThrow(/500/);
  });

  it('token recusado', async () => {
    const m = new LogtoManagement(comM2M(), vi.fn(async () => json({}, 401)) as typeof fetch);
    await expect(m.usuario('x')).rejects.toThrow(/401/);
  });
});
