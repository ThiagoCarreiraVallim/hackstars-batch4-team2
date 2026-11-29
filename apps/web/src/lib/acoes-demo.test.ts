import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as SessaoModulo from './sessao';
import type { Sessao } from './sessao';

const set = vi.fn();
const redirect = vi.fn();
const signOut = vi.fn();
const obterSessao = vi.fn<() => Promise<Sessao | null>>();
vi.mock('next/headers', () => ({ cookies: async () => ({ set }) }));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('@logto/next/server-actions', () => ({ signOut }));
vi.mock('./sessao', async (original) => ({
  ...(await original<typeof SessaoModulo>()),
  obterSessao,
}));

const { trocarPapelDemo, trocarUsuarioTeste } = await import('./acoes-demo');
const { sessaoDeClaims } = await import('./sessao');

const form = (dados: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(dados)) f.set(k, v);
  return f;
};

describe('trocarPapelDemo', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it('grava o papel válido no cookie e volta para a página', async () => {
    await trocarPapelDemo(form({ papel: 'diretoria', voltar: '/diretoria' }));
    expect(set).toHaveBeenCalledWith(
      'frota_papel_demo',
      'diretoria',
      expect.objectContaining({ httpOnly: true }),
    );
    expect(redirect).toHaveBeenCalledWith('/diretoria');
  });

  it('condutor vai para o /campo', async () => {
    await trocarPapelDemo(form({ papel: 'condutor' }));
    expect(redirect).toHaveBeenCalledWith('/campo');
  });

  it('ignora papel inválido e não faz nada em produção', async () => {
    await trocarPapelDemo(form({ papel: 'root' }));
    // papel legado do #127 também é inválido
    await trocarPapelDemo(form({ papel: 'admin_ti' }));
    vi.stubEnv('NODE_ENV', 'production');
    await trocarPapelDemo(form({ papel: 'diretoria' }));
    expect(set).not.toHaveBeenCalled();
  });
});

describe('trocarUsuarioTeste', () => {
  const LOGTO = {
    LOGTO_ENDPOINT: 'http://localhost:3001',
    LOGTO_APP_ID: 'app',
    LOGTO_APP_SECRET: 'segredo',
    LOGTO_BASE_URL: 'http://localhost:3000',
    LOGTO_COOKIE_SECRET: 'x'.repeat(32),
  };
  const ligar = () => {
    for (const [k, v] of Object.entries(LOGTO)) vi.stubEnv(k, v);
    vi.stubEnv('DEMO_ACESSO_RAPIDO', '1');
  };
  const demo = sessaoDeClaims({ username: 'demo_gestao_frota', roles: ['gestao_frota'] });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it('guarda a conta escolhida e sai do Logto de volta à raiz', async () => {
    ligar();
    obterSessao.mockResolvedValue(demo);
    await trocarUsuarioTeste(form({ usuario: 'demo_diretoria' }));
    expect(set).toHaveBeenCalledWith(
      'frota_troca_teste',
      'demo_diretoria',
      expect.objectContaining({ httpOnly: true, maxAge: 300, path: '/' }),
    );
    expect(signOut).toHaveBeenCalledWith(
      expect.objectContaining({ baseUrl: 'http://localhost:3000' }),
      'http://localhost:3000',
    );
  });

  it('não faz nada com o modo desligado, usuário que não é demo_* ou destino inválido', async () => {
    for (const [k, v] of Object.entries(LOGTO)) vi.stubEnv(k, v);
    obterSessao.mockResolvedValue(demo);
    await trocarUsuarioTeste(form({ usuario: 'demo_diretoria' }));

    vi.stubEnv('DEMO_ACESSO_RAPIDO', '1');
    obterSessao.mockResolvedValue(sessaoDeClaims({ username: 'ana', roles: ['gestao_frota'] }));
    await trocarUsuarioTeste(form({ usuario: 'demo_diretoria' }));

    obterSessao.mockResolvedValue(null);
    await trocarUsuarioTeste(form({ usuario: 'demo_diretoria' }));

    obterSessao.mockResolvedValue(demo);
    await trocarUsuarioTeste(form({ usuario: 'ana' }));

    expect(set).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });
});
