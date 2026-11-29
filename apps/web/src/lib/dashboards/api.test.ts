import { describe, expect, it, vi } from 'vitest';
import { METRIC } from '../assistente/__fixtures__/chat';
import { DASHBOARD_API, UUID_DASHBOARD, UUID_W1 } from './__fixtures__/dashboards';
import { ApiError, DashboardsApi, MSG_WIDGET_FORA } from './api';

const json = (corpo: unknown, status = 200) => Response.json(corpo, { status });

function api(...respostas: (Response | Error)[]) {
  const http = vi.fn();
  for (const r of respostas) {
    if (r instanceof Error) http.mockRejectedValueOnce(r);
    else http.mockResolvedValueOnce(r);
  }
  return { http, api: new DashboardsApi('http://api', async () => 'tok', http as never) };
}

const chamada = (http: ReturnType<typeof vi.fn>, i = 0) => {
  const [url, init] = http.mock.calls[i] as [string, RequestInit];
  return {
    url,
    metodo: init.method,
    corpo: init.body ? JSON.parse(String(init.body)) : undefined,
    init,
  };
};

describe('DashboardsApi', () => {
  it('obter: camelCase, papéis só os de gestão, layout em camelCase, sem o dono', async () => {
    const { http, api: a } = api(json(DASHBOARD_API));
    const d = await a.obter(UUID_DASHBOARD);
    expect(d).toMatchObject({
      id: UUID_DASHBOARD,
      compartilhadoCom: ['diretoria'],
      layout: { versao: 1, colunas: 12, alturaLinha: 40 },
      widgets: [
        { id: UUID_W1, dashboardId: UUID_DASHBOARD, argumentos: { de: '2026-10', ate: '2026-10' } },
      ],
    });
    expect(d).not.toHaveProperty('usuario_id');
    expect(chamada(http).init.headers).toMatchObject({ authorization: 'Bearer tok' });
  });

  it('layout torto vira o padrão', async () => {
    const { api: a } = api(json({ ...DASHBOARD_API, layout: { lixo: 1 } }));
    expect((await a.obter(UUID_DASHBOARD)).layout.colunas).toBe(12);
  });

  it('listar: resumo com total de widgets', async () => {
    const { api: a } = api(
      json([{ ...DASHBOARD_API, widgets: undefined, total_widgets: 3, proprio: false }]),
    );
    expect(await a.listar()).toEqual([
      {
        id: UUID_DASHBOARD,
        nome: 'Semana da filial',
        compartilhadoCom: ['diretoria'],
        proprio: false,
        totalWidgets: 3,
        atualizadoEm: '2026-11-20T15:00:00.000Z',
      },
    ]);
  });

  it('dados: filtros na query; widget fora do contrato vira erro só dele', async () => {
    const { http, api: a } = api(
      json({
        dashboard_id: UUID_DASHBOARD,
        gerado_em: '2026-11-20T15:00:00.000Z',
        widgets: [
          { id: 'w1', ok: true, artefato: METRIC },
          { id: 'w2', ok: true, artefato: { kind: 'mapa' } },
          { id: 'w3', ok: false, erro: { categoria: 'NOT_FOUND', mensagem: 'x' } },
          { lixo: true },
        ],
      }),
    );
    const d = await a.dados(UUID_DASHBOARD, { filial_id: 'f', de: '2026-09', ate: undefined });
    expect(chamada(http).url).toBe(
      `http://api/dashboards/${UUID_DASHBOARD}/dados?filial_id=f&de=2026-09`,
    );
    expect(d.widgets).toEqual([
      { id: 'w1', ok: true, artefato: METRIC },
      { id: 'w2', ok: false, erro: { categoria: 'INTERNAL', mensagem: MSG_WIDGET_FORA } },
      { id: 'w3', ok: false, erro: { categoria: 'NOT_FOUND', mensagem: 'x' } },
    ]);
    const { http: h2, api: b } = api(
      json({ dashboard_id: 'd', gerado_em: '2026-11-20T15:00:00.000Z', widgets: [] }),
    );
    await b.dados('d');
    expect(chamada(h2).url).toBe('http://api/dashboards/d/dados');
  });

  it('criar, fixar, atualizar, apagar, posições e widget: corpos em snake_case', async () => {
    const widget = DASHBOARD_API.widgets[0];
    const { http, api: a } = api(
      json(DASHBOARD_API, 201),
      json({ dashboard: { id: 'd2', nome: 'Meu painel' }, widget }, 201),
      json({ dashboard: { id: 'd3', nome: 'Outro' }, widget }, 201),
      json({}),
      new Response(null, { status: 204 }),
      json({ alterados: 1 }),
      new Response(null, { status: 204 }),
    );
    await a.criar('Semana', [{ ferramenta: 'nota_da_frota', argumentos: {}, titulo: 'Nota' }]);
    expect(chamada(http, 0)).toMatchObject({
      url: 'http://api/dashboards',
      metodo: 'POST',
      corpo: {
        nome: 'Semana',
        widgets: [{ ferramenta: 'nota_da_frota', argumentos: {}, titulo: 'Nota' }],
      },
    });
    expect(
      await a.fixar({ ferramenta: 'nota_da_frota', argumentos: { de: '2026-10' } }),
    ).toMatchObject({
      dashboardId: 'd2',
      nome: 'Meu painel',
    });
    expect(chamada(http, 1).corpo).toEqual({
      ferramenta: 'nota_da_frota',
      argumentos: { de: '2026-10' },
    });
    await a.fixar({ ferramenta: 'nota_da_frota', argumentos: {} }, 'd3');
    expect(chamada(http, 2).corpo).toMatchObject({ dashboard_id: 'd3' });
    await a.atualizar('d', { nome: 'X', compartilhadoCom: ['diretoria'] });
    expect(chamada(http, 3)).toMatchObject({
      metodo: 'PATCH',
      corpo: { nome: 'X', compartilhado_com: ['diretoria'] },
    });
    await a.apagar('d');
    expect(chamada(http, 4).metodo).toBe('DELETE');
    await a.salvarPosicoes('d', [{ id: 'w', posicao: { x: 0, y: 0, w: 1, h: 1 } }]);
    expect(chamada(http, 5)).toMatchObject({
      url: 'http://api/dashboards/d/widgets/posicoes',
      metodo: 'PUT',
      corpo: { posicoes: [{ id: 'w', posicao: { x: 0, y: 0, w: 1, h: 1 } }] },
    });
    await a.apagarWidget('d', 'w');
    expect(chamada(http, 6)).toMatchObject({
      url: 'http://api/dashboards/d/widgets/w',
      metodo: 'DELETE',
    });
  });

  it('tipo de gráfico (#134): vai no corpo ao fixar e no PATCH do widget', async () => {
    const widget = { ...DASHBOARD_API.widgets[0], kind: 'bars', visual: 'pizza' };
    const { http, api: a } = api(
      json({ dashboard: { id: 'd2', nome: 'Meu painel' }, widget }, 201),
      json(widget),
      json({ ...widget, visual: undefined }),
    );
    const f = await a.fixar({ ferramenta: 'gastos_por_periodo', argumentos: {}, visual: 'pizza' });
    expect(chamada(http, 0).corpo).toEqual({
      ferramenta: 'gastos_por_periodo',
      argumentos: {},
      visual: 'pizza',
    });
    expect(f.widget.visual).toBe('pizza');
    expect(await a.mudarVisual('d', 'w', 'pizza')).toMatchObject({ visual: 'pizza' });
    expect(chamada(http, 1)).toMatchObject({
      url: 'http://api/dashboards/d/widgets/w',
      metodo: 'PATCH',
      corpo: { visual: 'pizza' },
    });
    // API antiga, sem o campo: o widget fica com o padrão
    expect((await a.mudarVisual('d', 'w', null)).visual).toBeNull();
    expect(chamada(http, 2).corpo).toEqual({ visual: null });
  });

  it('erro da API vira ApiError com a mensagem; sem rede, 502; sem token, sem header', async () => {
    const { api: a } = api(json({ message: 'Só quem criou o dashboard pode alterá-lo.' }, 403));
    await expect(a.apagar('d')).rejects.toMatchObject({
      status: 403,
      message: 'Só quem criou o dashboard pode alterá-lo.',
    });
    const { api: b } = api(new TypeError('fetch failed'));
    await expect(b.listar()).rejects.toBeInstanceOf(ApiError);
    const { api: c } = api(new Response('x', { status: 500 }));
    await expect(c.listar()).rejects.toMatchObject({ status: 500, message: 'Falha na API (500)' });
    const http = vi.fn().mockResolvedValue(json([]));
    await new DashboardsApi('http://api', async () => undefined, http as never).listar();
    expect((http.mock.calls[0]![1] as RequestInit).headers).toEqual({});
  });
});
