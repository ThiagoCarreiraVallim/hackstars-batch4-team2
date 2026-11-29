import { describe, expect, it, vi } from 'vitest';
import { DashboardsApi } from './api';
import { criarDashboardsApi, obterDashboardsApi, podeVerDashboards } from './cliente';

describe('cliente dos dashboards', () => {
  it('mesmos papéis do assistente', () => {
    expect(podeVerDashboards({ papeis: ['financeiro'] })).toBe(true);
    expect(podeVerDashboards({ papeis: ['condutor'] })).toBe(false);
    expect(podeVerDashboards(null)).toBe(false);
  });

  it('usa API_URL e o token', async () => {
    const http = vi.fn().mockResolvedValue(Response.json([]));
    const api = criarDashboardsApi(
      async () => 'tok',
      { API_URL: 'http://api:4000/' },
      http as never,
    );
    expect(api).toBeInstanceOf(DashboardsApi);
    await api.listar();
    expect(http.mock.calls[0]![0]).toBe('http://api:4000/dashboards');
  });

  it('obterDashboardsApi monta o cliente sem tocar no Logto', () => {
    expect(obterDashboardsApi('pagina')).toBeInstanceOf(DashboardsApi);
    expect(obterDashboardsApi('acao')).toBeInstanceOf(DashboardsApi);
  });
});
