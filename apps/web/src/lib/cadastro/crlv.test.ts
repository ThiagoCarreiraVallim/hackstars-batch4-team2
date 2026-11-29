import { describe, expect, it, vi } from 'vitest';
import { ApiError, type CadastroApi } from './api';
import { baixarCrlv } from './crlv';

const ID = 'd0000000-0000-4000-8000-000000000001';

function api(extra: Partial<Record<'crlv' | 'idPorPlaca', ReturnType<typeof vi.fn>>> = {}) {
  return {
    crlv: vi.fn().mockResolvedValue(
      new Response('%PDF', {
        headers: {
          'content-type': 'application/pdf',
          'content-disposition': 'attachment; filename="CRLV-ABC1D23.pdf"',
        },
      }),
    ),
    idPorPlaca: vi.fn().mockResolvedValue(ID),
    ...extra,
  } as unknown as CadastroApi & Record<'crlv' | 'idPorPlaca', ReturnType<typeof vi.fn>>;
}

describe('baixarCrlv', () => {
  it('repassa o arquivo da API como anexo, sem cache', async () => {
    const a = api();
    const r = await baixarCrlv(ID, a);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-disposition')).toBe('attachment; filename="CRLV-ABC1D23.pdf"');
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(await r.text()).toBe('%PDF');
    expect(a.idPorPlaca).not.toHaveBeenCalled();
  });

  it('pela placa, resolve o id antes', async () => {
    const a = api();
    await baixarCrlv('ABC1D23', a);
    expect(a.idPorPlaca).toHaveBeenCalledWith('ABC1D23');
    expect(a.crlv).toHaveBeenCalledWith(ID);
  });

  it('erro da API vira texto com o status', async () => {
    const r = await baixarCrlv(
      ID,
      api({ crlv: vi.fn().mockRejectedValue(new ApiError(403, 'O CRLV não está liberado.')) }),
    );
    expect(r.status).toBe(403);
    expect(await r.text()).toBe('O CRLV não está liberado.');
    const outro = await baixarCrlv(ID, api({ crlv: vi.fn().mockRejectedValue(new Error('x')) }));
    expect(outro.status).toBe(502);
  });
});
