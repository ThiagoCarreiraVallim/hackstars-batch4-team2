import { describe, expect, it, vi } from 'vitest';
import { DADOS, DASHBOARD, UUID_DASHBOARD } from './__fixtures__/dashboards';
import { ApiError } from './api';
import {
  MSG_DADOS,
  MSG_LISTA,
  MSG_NAO_ACHOU,
  carregarDashboard,
  carregarLista,
  rotuloAtualizacao,
} from './tela';

const opcoes = async () => ({
  empresas: [{ id: 'e', nome: 'Amazônia' }],
  unidades: [{ id: 'f', nome: 'AM Sinop' }],
  setores: [],
});

describe('carregarLista', () => {
  it('lista ou a mensagem do erro', async () => {
    expect(await carregarLista({ listar: async () => [] })).toEqual({ dashboards: [], erro: null });
    expect(
      await carregarLista({
        listar: () => Promise.reject(new ApiError(403, 'Seu perfil não usa dashboards.')),
      }),
    ).toEqual({ dashboards: [], erro: 'Seu perfil não usa dashboards.' });
    expect(await carregarLista({ listar: () => Promise.reject(new Error('x')) })).toEqual({
      dashboards: [],
      erro: MSG_LISTA,
    });
  });
});

describe('carregarDashboard', () => {
  const dados = {
    dashboardId: UUID_DASHBOARD,
    geradoEm: '2026-11-20T15:00:00.000Z',
    widgets: DADOS,
  };

  it('dashboard, dados com os filtros e nomes do filtro global', async () => {
    const api = {
      obter: vi.fn().mockResolvedValue(DASHBOARD),
      dados: vi.fn().mockResolvedValue(dados),
    };
    const t = await carregarDashboard(api, UUID_DASHBOARD, { filial_id: 'f' }, opcoes as never);
    expect(api.dados).toHaveBeenCalledWith(UUID_DASHBOARD, { filial_id: 'f' });
    expect(t).toMatchObject({ ok: true, dashboard: DASHBOARD, dados, erroDados: null });
    expect(t.ok && t.nomes.unidades).toEqual({ f: 'AM Sinop' });
  });

  it('id torto ou 404 = não encontrado; dados que falham não derrubam a grade', async () => {
    const nunca = { obter: vi.fn(), dados: vi.fn() };
    expect(await carregarDashboard(nunca, 'abc', {}, opcoes as never)).toEqual({
      ok: false,
      erro: MSG_NAO_ACHOU,
    });
    expect(nunca.obter).not.toHaveBeenCalled();
    const sumiu = {
      obter: () => Promise.reject(new ApiError(404, 'x')),
      dados: () => Promise.reject(new ApiError(404, 'x')),
    };
    expect(await carregarDashboard(sumiu, UUID_DASHBOARD, {}, opcoes as never)).toEqual({
      ok: false,
      erro: MSG_NAO_ACHOU,
    });
    const caiu = {
      obter: async () => DASHBOARD,
      dados: () => Promise.reject(new Error('rede')),
    };
    const t = await carregarDashboard(caiu, UUID_DASHBOARD, {}, () =>
      Promise.reject(new Error('x')),
    );
    expect(t).toMatchObject({ ok: true, dados: null, erroDados: MSG_DADOS });
    const limite = {
      obter: async () => DASHBOARD,
      dados: () => Promise.reject(new ApiError(429, 'Espere.')),
    };
    expect(await carregarDashboard(limite, UUID_DASHBOARD, {}, opcoes as never)).toMatchObject({
      erroDados: 'Espere.',
    });
    const fora = { obter: () => Promise.reject(new Error('x')), dados: async () => dados };
    expect(await carregarDashboard(fora, UUID_DASHBOARD, {}, opcoes as never)).toEqual({
      ok: false,
      erro: 'Não deu para abrir o dashboard agora.',
    });
  });
});

describe('rotuloAtualizacao', () => {
  it('hora de Cuiabá', () => {
    expect(rotuloAtualizacao('2026-11-20T15:05:00.000Z')).toBe(
      'Dados de agora · atualizado às 11:05',
    );
    expect(rotuloAtualizacao(undefined)).toBeNull();
  });
});
