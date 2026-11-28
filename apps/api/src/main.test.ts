import { describe, expect, it, vi } from 'vitest';
import { ENV_TESTE } from './__fixtures__/config';

const listen = vi.fn().mockResolvedValue(undefined);
vi.mock('./app', () => ({ criarApp: vi.fn(async () => ({ listen })) }));

describe('main', () => {
  it('valida o ambiente e escuta na PORT', async () => {
    const { iniciar } = await import('./main');
    await iniciar({ ...ENV_TESTE, PORT: '4123' });
    expect(listen).toHaveBeenCalledWith(4123);
  });

  it('não sobe com ambiente inválido', async () => {
    const { iniciar } = await import('./main');
    await expect(iniciar({})).rejects.toThrow(/Configuração inválida/);
  });
});
