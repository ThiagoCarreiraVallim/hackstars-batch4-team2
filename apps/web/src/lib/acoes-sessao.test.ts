import { afterEach, describe, expect, it, vi } from 'vitest';

const del = vi.fn();
const redirect = vi.fn();
const signOut = vi.fn();
vi.mock('next/headers', () => ({ cookies: async () => ({ delete: del }) }));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('@logto/next/server-actions', () => ({ signOut }));
vi.mock('./logto', () => ({
  getLogtoConfig: () => ({ baseUrl: 'https://frota.exemplo' }),
}));

const { sair } = await import('./acoes-sessao');

describe('sair', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it('na sessão simulada limpa o papel de demo e volta ao início', async () => {
    vi.stubEnv('SESSAO_SIMULADA', '1');
    await sair();
    expect(del).toHaveBeenCalledWith('frota_papel_demo');
    expect(redirect).toHaveBeenCalledWith('/');
    expect(signOut).not.toHaveBeenCalled();
  });

  it('com Logto encerra a sessão lá', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    await sair();
    expect(del).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalledWith(
      { baseUrl: 'https://frota.exemplo' },
      'https://frota.exemplo',
    );
  });
});
