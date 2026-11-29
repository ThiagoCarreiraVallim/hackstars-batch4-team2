import { describe, expect, it, vi } from 'vitest';
import { sessaoSimulada } from './sessao';

vi.mock('./chamados-api/cliente', () => ({ obterChamadosApi: () => ({ listar: vi.fn() }) }));
const { carregarContadoresMenu } = await import('./contadores-menu');

const gestao = sessaoSimulada('gestao_frota', {});

describe('contadores do menu', () => {
  it('chamados novos de quem gere chamados', async () => {
    const listar = vi.fn().mockResolvedValue([{}, {}, {}]);
    expect(await carregarContadoresMenu(gestao, () => ({ listar }))).toEqual({
      '/chamados': { total: 3, rotulo: 'chamados novos' },
    });
    expect(listar).toHaveBeenCalledWith({ etapa: 'novo', limite: 100 });
    const um = vi.fn().mockResolvedValue([{}]);
    expect((await carregarContadoresMenu(gestao, () => ({ listar: um })))['/chamados']).toEqual({
      total: 1,
      rotulo: 'chamado novo',
    });
  });

  it('sem dado (zero ou falha da API) ou sem permissão, sem badge', async () => {
    const zero = vi.fn().mockResolvedValue([]);
    expect(await carregarContadoresMenu(gestao, () => ({ listar: zero }))).toEqual({});
    const falha = vi.fn().mockRejectedValue(new Error('fora'));
    expect(await carregarContadoresMenu(gestao, () => ({ listar: falha }))).toEqual({});
    const nunca = vi.fn();
    expect(
      await carregarContadoresMenu(sessaoSimulada('diretoria', {}), () => ({ listar: nunca })),
    ).toEqual({});
    expect(nunca).not.toHaveBeenCalled();
    expect(await carregarContadoresMenu(null)).toEqual({});
  });
});
