import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../usuarios/api';
import { indicadores } from './__fixtures__/indicadores';
import { carregarAntesDepois } from './tela';

const UUID = 'f1000000-0000-4000-8000-000000000001';

describe('carregarAntesDepois', () => {
  it('repassa só filtros válidos (uuid)', async () => {
    const get = vi.fn().mockResolvedValue(indicadores());
    const r = await carregarAntesDepois({ get }, { filial_id: UUID, departamento: 'x' });
    expect(r.ok).toBe(true);
    expect(get.mock.calls[0]![2]).toEqual({ filial_id: UUID, departamento: undefined });
  });

  it('erro da API vira estado de erro com a mensagem', async () => {
    const get = vi.fn().mockRejectedValue(new ApiError(502, 'Não foi possível falar com a API.'));
    expect(await carregarAntesDepois({ get }, {})).toEqual({
      ok: false,
      erro: 'Não foi possível falar com a API.',
    });
    get.mockRejectedValue('?');
    expect(await carregarAntesDepois({ get }, {})).toEqual({
      ok: false,
      erro: 'Não foi possível carregar.',
    });
  });
});
