import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Api from './api';
import { apiFalsa, veiculo, veiculo2, VEICULO2_ID } from './__fixtures__/campo';

const set = vi.fn();
const revalidatePath = vi.fn();
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined, set }),
}));
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('./api', async (original) => ({
  ...(await original<typeof Api>()),
  obterCampoApi: () => apiFalsa({ veiculosDoCondutor: async () => [veiculo, veiculo2] }),
}));

const { trocarVeiculo } = await import('./acoes');

describe('trocarVeiculo', () => {
  afterEach(() => vi.clearAllMocks());

  it('grava o cookie httpOnly de 30 dias e recarrega o /campo', async () => {
    expect(await trocarVeiculo(VEICULO2_ID)).toEqual({ ok: true });
    expect(set).toHaveBeenCalledWith(
      'frotai_campo_veiculo',
      VEICULO2_ID,
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', maxAge: 2_592_000, path: '/' }),
    );
    expect(revalidatePath).toHaveBeenCalledWith('/campo', 'layout');
  });

  it('recusa veículo que não é da pessoa', async () => {
    expect(await trocarVeiculo('00000000-0000-4000-8000-000000000999')).toEqual({ ok: false });
    expect(set).not.toHaveBeenCalled();
  });
});
