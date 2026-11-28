import { describe, expect, it, vi } from 'vitest';
import { AuthMiddleware } from './auth.middleware';

const req = (authorization?: string) => ({ header: () => authorization }) as never;
const res = () =>
  ({ locals: {} as Record<string, unknown> }) as never as { locals: Record<string, unknown> };

describe('AuthMiddleware', () => {
  const ok = vi.fn().mockResolvedValue({ sub: 'u', scopes: ['usuarios:gerir'], roles: [] });

  it('libera com token válido e escopo certo', async () => {
    const next = vi.fn();
    const r = res();
    await new AuthMiddleware(ok).exigir('usuarios:gerir')(req('Bearer abc'), r as never, next);
    expect(next).toHaveBeenCalled();
    expect(r.locals.ator).toEqual({ sub: 'u', scopes: ['usuarios:gerir'] });
  });
  it('401 sem token', async () => {
    await expect(
      new AuthMiddleware(ok).exigir('usuarios:gerir')(req(), res() as never, vi.fn()),
    ).rejects.toMatchObject({ status: 401 });
  });
  it('401 com token inválido', async () => {
    const ruim = vi.fn().mockRejectedValue(new Error('jwt'));
    await expect(
      new AuthMiddleware(ruim).exigir('usuarios:gerir')(req('Bearer x'), res() as never, vi.fn()),
    ).rejects.toMatchObject({ status: 401 });
  });
  it('403 sem o escopo', async () => {
    const sem = vi.fn().mockResolvedValue({ sub: 'u', scopes: ['veiculos:ler'], roles: [] });
    await expect(
      new AuthMiddleware(sem).exigir('usuarios:gerir')(req('Bearer x'), res() as never, vi.fn()),
    ).rejects.toMatchObject({ status: 403 });
  });
  it('desativado (dev) dispensa o token', async () => {
    const next = vi.fn();
    const r = res();
    await new AuthMiddleware(ok, true).exigir('usuarios:gerir')(req(), r as never, next);
    expect(next).toHaveBeenCalled();
    expect(r.locals.ator).toMatchObject({ sub: 'dev' });
  });
});
