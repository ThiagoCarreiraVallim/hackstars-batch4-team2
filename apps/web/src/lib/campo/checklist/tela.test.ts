import { describe, expect, it, vi } from 'vitest';
import { CONDUTOR, MODELO, VEICULO } from './__fixtures__/modelo';
import { ApiError, type ChecklistCampoApi } from './api';
import { carregarTela } from './tela';

const CONDUTORA = { roles: ['condutor'] } as never;
const OUTRO = 'c1000000-0000-4000-8000-000000000002';

function apiFalsa(over: Partial<Record<keyof ChecklistCampoApi, unknown>> = {}) {
  return {
    me: vi.fn().mockResolvedValue({ condutorId: CONDUTOR, nome: null }),
    veiculo: vi.fn(async (id: string) => (id === OUTRO ? { ...VEICULO, id: OUTRO } : null)),
    veiculosDoCondutor: vi.fn().mockResolvedValue([VEICULO]),
    modeloVigente: vi.fn().mockResolvedValue(MODELO),
    semana: vi.fn().mockResolvedValue(null),
    ultimoChecklistEm: vi.fn().mockResolvedValue(null),
    ...over,
  } as unknown as ChecklistCampoApi;
}

const AGORA = new Date('2026-11-25T14:00:00Z');

describe('carregarTela', () => {
  it('veículo da URL, depois do cookie, depois o 1º do condutor', async () => {
    const api = apiFalsa();
    const url = await carregarTela({ sessao: CONDUTORA, api, veiculoUrl: OUTRO, agora: AGORA });
    expect(url).toMatchObject({ tipo: 'ok', veiculo: { id: OUTRO }, condutorId: CONDUTOR });
    const cookie = await carregarTela({
      sessao: CONDUTORA,
      api,
      veiculoCookie: OUTRO,
      agora: AGORA,
    });
    expect(cookie).toMatchObject({ veiculo: { id: OUTRO } });
    const padrao = await carregarTela({ sessao: CONDUTORA, api, veiculoUrl: 'lixo', agora: AGORA });
    expect(padrao).toMatchObject({
      tipo: 'ok',
      veiculo: { id: VEICULO.id },
      situacao: { status: 'pendente' },
    });
    expect(api.veiculosDoCondutor).toHaveBeenCalledWith(CONDUTOR);
  });

  it('sem veículo, sem modelo, sem permissão e erro de rede', async () => {
    expect(
      await carregarTela({
        sessao: CONDUTORA,
        api: apiFalsa({ veiculosDoCondutor: vi.fn().mockResolvedValue([]) }),
      }),
    ).toEqual({ tipo: 'sem_veiculo' });
    expect(
      await carregarTela({
        sessao: CONDUTORA,
        api: apiFalsa({ modeloVigente: vi.fn().mockResolvedValue(null) }),
      }),
    ).toEqual({ tipo: 'sem_modelo' });
    expect(
      await carregarTela({ sessao: { roles: ['diretoria'] } as never, api: apiFalsa() }),
    ).toEqual({
      tipo: 'sem_permissao',
    });
    expect(
      await carregarTela({
        sessao: CONDUTORA,
        api: apiFalsa({ me: vi.fn().mockRejectedValue(new ApiError(403, 'x')) }),
      }),
    ).toEqual({ tipo: 'sem_permissao' });
    expect(
      await carregarTela({
        sessao: CONDUTORA,
        api: apiFalsa({ me: vi.fn().mockRejectedValue(new ApiError(502, 'x')) }),
      }),
    ).toEqual({ tipo: 'erro' });
  });
});
