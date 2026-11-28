import { afterEach, describe, expect, it, vi } from 'vitest';

const set = vi.fn();
const redirect = vi.fn();
vi.mock('next/headers', () => ({ cookies: async () => ({ set }) }));
vi.mock('next/navigation', () => ({ redirect }));

const { trocarPapelDemo } = await import('./acoes-demo');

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
    await trocarPapelDemo(form({ papel: 'admin_ti', voltar: '/configuracoes/whatsapp' }));
    expect(set).toHaveBeenCalledWith(
      'frota_papel_demo',
      'admin_ti',
      expect.objectContaining({ httpOnly: true }),
    );
    expect(redirect).toHaveBeenCalledWith('/configuracoes/whatsapp');
  });

  it('condutor vai para o /campo', async () => {
    await trocarPapelDemo(form({ papel: 'condutor' }));
    expect(redirect).toHaveBeenCalledWith('/campo');
  });

  it('ignora papel inválido e não faz nada em produção', async () => {
    await trocarPapelDemo(form({ papel: 'root' }));
    vi.stubEnv('NODE_ENV', 'production');
    await trocarPapelDemo(form({ papel: 'admin_ti' }));
    expect(set).not.toHaveBeenCalled();
  });
});
