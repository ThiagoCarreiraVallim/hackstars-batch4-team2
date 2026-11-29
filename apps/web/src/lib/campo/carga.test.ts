import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { carregar } from './carga';

describe('carregar', () => {
  it('devolve o dado ou o erro sem lançar', async () => {
    expect(await carregar(async () => 1)).toEqual({ ok: true, dado: 1 });
    expect(
      await carregar(async () => {
        throw new ApiError(403, 'x');
      }),
    ).toEqual({ ok: false, proibido: true });
    expect(
      await carregar(async () => {
        throw new Error('x');
      }),
    ).toEqual({ ok: false, proibido: false });
  });
});
