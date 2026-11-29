import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DASHBOARD, UUID_DASHBOARD, UUID_W1, W_GASTO } from './__fixtures__/dashboards';
import { ApiError } from './api';
import type * as Cliente from './cliente';

const sessao = vi.fn();
const api = {
  listar: vi.fn(),
  criar: vi.fn(),
  fixar: vi.fn(),
  atualizar: vi.fn(),
  apagar: vi.fn(),
  salvarPosicoes: vi.fn(),
  apagarWidget: vi.fn(),
  mudarVisual: vi.fn(),
};
const revalidar = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath: (p: string) => revalidar(p) }));
vi.mock('../sessao', () => ({ obterSessao: () => sessao() }));
vi.mock('./cliente', async (original) => ({
  ...(await original<typeof Cliente>()),
  obterDashboardsApi: () => api,
}));

const {
  apagarDashboardAcao,
  atualizarDashboardAcao,
  criarDashboardAcao,
  fixarNoPainelAcao,
  meusDashboardsAcao,
  mudarVisualWidgetAcao,
  removerWidgetAcao,
  salvarPosicoesAcao,
} = await import('./acoes');

const SEM_PERFIL = { ok: false, mensagem: 'Seu perfil não usa dashboards.' };

describe('ações dos dashboards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessao.mockResolvedValue({ papeis: ['gestor_filial'], simulada: false });
  });

  it('fixar: no escolhido, no mais recente ou num novo', async () => {
    api.fixar.mockResolvedValue({ dashboardId: 'd1', nome: 'Meu painel', widget: W_GASTO });
    expect(
      await fixarNoPainelAcao({ ferramenta: 'nota_da_frota', argumentos: { de: '2026-10' } }),
    ).toEqual({
      ok: true,
      mensagem: 'Fixado em “Meu painel”.',
      dashboardId: 'd1',
      nome: 'Meu painel',
    });
    expect(api.fixar).toHaveBeenCalledWith(
      { ferramenta: 'nota_da_frota', argumentos: { de: '2026-10' } },
      undefined,
    );
    await fixarNoPainelAcao({
      ferramenta: 'nota_da_frota',
      argumentos: {},
      dashboardId: UUID_DASHBOARD,
    });
    expect(api.fixar).toHaveBeenLastCalledWith(
      { ferramenta: 'nota_da_frota', argumentos: {} },
      UUID_DASHBOARD,
    );

    api.criar.mockResolvedValue(DASHBOARD);
    const novo = await fixarNoPainelAcao({
      ferramenta: 'nota_da_frota',
      argumentos: {},
      titulo: 'Nota',
      novoNome: 'Semana',
    });
    expect(novo).toMatchObject({ ok: true, dashboardId: UUID_DASHBOARD });
    expect(api.criar).toHaveBeenCalledWith('Semana', [
      { ferramenta: 'nota_da_frota', argumentos: {}, titulo: 'Nota' },
    ]);
    expect(revalidar).toHaveBeenCalledWith('/dashboards');
  });

  it('fixar: entrada torta, sem perfil e erro da API', async () => {
    expect(await fixarNoPainelAcao({ ferramenta: 'Nota!', argumentos: {} })).toEqual({
      ok: false,
      mensagem: 'Ferramenta inválida.',
    });
    expect(api.fixar).not.toHaveBeenCalled();
    api.fixar.mockRejectedValueOnce(new ApiError(422, 'Essa consulta não vira widget.'));
    expect(await fixarNoPainelAcao({ ferramenta: 'gerar_grafico', argumentos: {} })).toEqual({
      ok: false,
      mensagem: 'Essa consulta não vira widget.',
    });
    api.fixar.mockRejectedValueOnce(new Error('bug'));
    await expect(
      fixarNoPainelAcao({ ferramenta: 'nota_da_frota', argumentos: {} }),
    ).rejects.toThrow('bug');
    sessao.mockResolvedValue({ papeis: ['condutor'] });
    expect(await fixarNoPainelAcao({ ferramenta: 'nota_da_frota', argumentos: {} })).toEqual(
      SEM_PERFIL,
    );
    expect(await meusDashboardsAcao()).toEqual(SEM_PERFIL);
    expect(await criarDashboardAcao('x')).toEqual(SEM_PERFIL);
    expect(await atualizarDashboardAcao({ id: UUID_DASHBOARD, nome: 'x' })).toEqual(SEM_PERFIL);
    expect(await apagarDashboardAcao(UUID_DASHBOARD)).toEqual(SEM_PERFIL);
    expect(await salvarPosicoesAcao({ id: UUID_DASHBOARD, posicoes: [] })).toEqual(SEM_PERFIL);
    expect(await removerWidgetAcao(UUID_DASHBOARD, UUID_W1)).toEqual(SEM_PERFIL);
  });

  it('meus dashboards: só os próprios', async () => {
    api.listar.mockResolvedValue([
      { id: 'a', nome: 'Meu', proprio: true },
      { id: 'b', nome: 'Da frota', proprio: false },
    ]);
    expect(await meusDashboardsAcao()).toEqual({
      ok: true,
      mensagem: '',
      dashboards: [{ id: 'a', nome: 'Meu' }],
    });
    api.listar.mockRejectedValueOnce(new ApiError(502, 'Fora.'));
    expect(await meusDashboardsAcao()).toEqual({ ok: false, mensagem: 'Fora.' });
  });

  it('criar, renomear, compartilhar e apagar', async () => {
    api.criar.mockResolvedValue(DASHBOARD);
    expect(await criarDashboardAcao('  Semana  ')).toEqual({
      ok: true,
      mensagem: 'Dashboard “Semana da filial” criado.',
      id: UUID_DASHBOARD,
    });
    expect(api.criar).toHaveBeenCalledWith('Semana');
    expect(await criarDashboardAcao('   ')).toEqual({
      ok: false,
      mensagem: 'Informe o nome do dashboard.',
    });
    api.criar.mockRejectedValueOnce(new ApiError(409, 'Já existe um dashboard com esse nome.'));
    expect((await criarDashboardAcao('Semana')).mensagem).toBe(
      'Já existe um dashboard com esse nome.',
    );

    expect(await atualizarDashboardAcao({ id: UUID_DASHBOARD, nome: 'Novo' })).toEqual({
      ok: true,
      mensagem: 'Nome salvo.',
    });
    expect(
      await atualizarDashboardAcao({ id: UUID_DASHBOARD, compartilhadoCom: ['diretoria'] }),
    ).toEqual({ ok: true, mensagem: 'Compartilhamento salvo.' });
    expect(api.atualizar).toHaveBeenLastCalledWith(UUID_DASHBOARD, {
      compartilhadoCom: ['diretoria'],
    });
    expect((await atualizarDashboardAcao({ id: UUID_DASHBOARD })).ok).toBe(false);
    expect(
      (
        await atualizarDashboardAcao({
          id: UUID_DASHBOARD,
          compartilhadoCom: ['condutor' as never],
        })
      ).ok,
    ).toBe(false);
    api.atualizar.mockRejectedValueOnce(
      new ApiError(403, 'Só quem criou o dashboard pode alterá-lo.'),
    );
    expect((await atualizarDashboardAcao({ id: UUID_DASHBOARD, nome: 'x' })).ok).toBe(false);

    expect(await apagarDashboardAcao(UUID_DASHBOARD)).toEqual({
      ok: true,
      mensagem: 'Dashboard apagado.',
    });
    expect(await apagarDashboardAcao('x')).toEqual({ ok: false, mensagem: 'Dados inválidos.' });
    api.apagar.mockRejectedValueOnce(new ApiError(404, 'Dashboard não encontrado.'));
    expect((await apagarDashboardAcao(UUID_DASHBOARD)).mensagem).toBe('Dashboard não encontrado.');
  });

  it('grade: posições e remover widget', async () => {
    const posicoes = [{ id: UUID_W1, posicao: { x: 0, y: 0, w: 6, h: 4 } }];
    expect(await salvarPosicoesAcao({ id: UUID_DASHBOARD, posicoes })).toEqual({
      ok: true,
      mensagem: 'Grade salva.',
    });
    expect(api.salvarPosicoes).toHaveBeenCalledWith(UUID_DASHBOARD, posicoes);
    expect(
      (
        await salvarPosicoesAcao({
          id: UUID_DASHBOARD,
          posicoes: [{ id: UUID_W1, posicao: { x: 9, y: 0, w: 6, h: 4 } }],
        })
      ).ok,
    ).toBe(false);
    api.salvarPosicoes.mockRejectedValueOnce(new ApiError(403, 'Só o dono.'));
    expect((await salvarPosicoesAcao({ id: UUID_DASHBOARD, posicoes })).mensagem).toBe(
      'Só o dono.',
    );

    expect(await removerWidgetAcao(UUID_DASHBOARD, UUID_W1)).toEqual({
      ok: true,
      mensagem: 'Widget removido.',
    });
    expect(api.apagarWidget).toHaveBeenCalledWith(UUID_DASHBOARD, UUID_W1);
    expect(await removerWidgetAcao(UUID_DASHBOARD, 'x')).toEqual({
      ok: false,
      mensagem: 'Dados inválidos.',
    });
    api.apagarWidget.mockRejectedValueOnce(new ApiError(404, 'Widget não encontrado.'));
    expect((await removerWidgetAcao(UUID_DASHBOARD, UUID_W1)).mensagem).toBe(
      'Widget não encontrado.',
    );
  });

  it('tipo de gráfico: fixar leva o tipo; trocar no widget grava (#134)', async () => {
    api.fixar.mockResolvedValue({ dashboardId: 'd1', nome: 'Meu painel', widget: W_GASTO });
    await fixarNoPainelAcao({ ferramenta: 'gastos_por_periodo', argumentos: {}, visual: 'donut' });
    expect(api.fixar).toHaveBeenCalledWith(
      { ferramenta: 'gastos_por_periodo', argumentos: {}, visual: 'donut' },
      undefined,
    );
    expect(
      (
        await fixarNoPainelAcao({
          ferramenta: 'gastos_por_periodo',
          argumentos: {},
          visual: 'x' as never,
        })
      ).ok,
    ).toBe(false);

    const entrada = { id: UUID_DASHBOARD, widgetId: UUID_W1, visual: 'radar' as const };
    expect(await mudarVisualWidgetAcao(entrada)).toEqual({
      ok: true,
      mensagem: 'Tipo de gráfico salvo.',
    });
    expect(api.mudarVisual).toHaveBeenCalledWith(UUID_DASHBOARD, UUID_W1, 'radar');
    await mudarVisualWidgetAcao({ ...entrada, visual: null });
    expect(api.mudarVisual).toHaveBeenLastCalledWith(UUID_DASHBOARD, UUID_W1, null);
    expect((await mudarVisualWidgetAcao({ ...entrada, widgetId: 'x' })).ok).toBe(false);
    api.mudarVisual.mockRejectedValueOnce(new ApiError(403, 'Só o dono.'));
    expect((await mudarVisualWidgetAcao(entrada)).mensagem).toBe('Só o dono.');
    sessao.mockResolvedValue({ papeis: ['condutor'] });
    expect(await mudarVisualWidgetAcao(entrada)).toEqual(SEM_PERFIL);
  });
});
