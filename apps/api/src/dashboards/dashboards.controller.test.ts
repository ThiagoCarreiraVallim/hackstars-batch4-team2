import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DashboardsRepositorioFalso, mcpDeTeste } from '../__fixtures__/dashboards';
import { F_SINOP } from '../__fixtures__/mcp';
import { criarAppModulo, TOKEN_SERVICO, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { McpService } from '../mcp/mcp.service';
import { DashboardsModule } from './dashboards.module';
import { DashboardsRepositorio } from './dashboards.repositorio';

describe('DashboardsController (HTTP)', () => {
  let t: AppModulo;
  let repo: DashboardsRepositorioFalso;
  const ana = tokenPessoa('sub-ana', 'gestao_frota');
  const gil = tokenPessoa('sub-gil', 'gestor_filial');
  const condutor = tokenPessoa('sub-cond', 'condutor');

  beforeAll(async () => {
    repo = new DashboardsRepositorioFalso();
    t = await criarAppModulo(DashboardsModule, [
      [DashboardsRepositorio, repo],
      [McpService, mcpDeTeste()],
    ]);
  });
  afterAll(() => t.fechar());
  beforeEach(() => {
    repo.limpar();
    t.auditoria.registrar.mockClear();
  });

  it('POST cria (201) em snake_case; GET lista e GET :id traz os widgets', async () => {
    const r = await t
      .http()
      .post('/dashboards')
      .set('Authorization', ana)
      .send({
        nome: 'Semana',
        compartilhado_com: ['gestor_filial'],
        widgets: [{ ferramenta: 'gastos_por_periodo', argumentos: { filial_id: F_SINOP } }],
      })
      .expect(201);
    expect(r.body).toMatchObject({
      nome: 'Semana',
      compartilhado_com: ['gestor_filial'],
      proprio: true,
      layout: { versao: 1, colunas: 12, altura_linha: 40 },
      widgets: [
        {
          ferramenta: 'gastos_por_periodo',
          argumentos: { filial_id: F_SINOP },
          kind: 'bars',
          titulo: 'Gastos por período',
          posicao: { x: 0, y: 0, w: 6, h: 10 },
        },
      ],
    });
    expect(r.body).not.toHaveProperty('usuario_id');

    const lista = await t.http().get('/dashboards').set('Authorization', gil).expect(200);
    expect(lista.body).toEqual([
      expect.objectContaining({ id: r.body.id, proprio: false, total_widgets: 1 }),
    ]);
    const um = await t.http().get(`/dashboards/${r.body.id}`).set('Authorization', gil).expect(200);
    expect(um.body.widgets).toHaveLength(1);
  });

  it('editar o compartilhado = 403; condutor e token de serviço = 403; id torto = 400', async () => {
    const r = await t
      .http()
      .post('/dashboards')
      .set('Authorization', ana)
      .send({ nome: 'Da frota', compartilhado_com: ['gestor_filial'] })
      .expect(201);
    const msg = await t
      .http()
      .patch(`/dashboards/${r.body.id}`)
      .set('Authorization', gil)
      .send({ nome: 'Meu' })
      .expect(403);
    expect(msg.body.message).toBe('Só quem criou o dashboard pode alterá-lo.');
    await t.http().get('/dashboards').set('Authorization', condutor).expect(403);
    await t.http().get('/dashboards').set('Authorization', TOKEN_SERVICO).expect(403);
    await t.http().get('/dashboards/abc').set('Authorization', ana).expect(400);
  });

  it('GET :id/dados: artefato inteiro (camelCase), com os filtros da URL', async () => {
    const r = await t
      .http()
      .post('/dashboards')
      .set('Authorization', ana)
      .send({ nome: 'Dados', widgets: [{ ferramenta: 'gastos_por_periodo' }] })
      .expect(201);
    const d = await t
      .http()
      .get(`/dashboards/${r.body.id}/dados`)
      .query({ filial_id: F_SINOP, de: '2026-09', ate: '2026-10' })
      .set('Authorization', ana)
      .expect(200);
    expect(d.body).toEqual({
      dashboard_id: r.body.id,
      gerado_em: expect.any(String),
      widgets: [
        {
          id: r.body.widgets[0].id,
          ok: true,
          artefato: expect.objectContaining({
            kind: 'bars',
            bars: [{ label: `filial:${F_SINOP}`, value: 100 }],
            period: { from: '2026-09', to: '2026-10' },
          }),
        },
      ],
    });
    await t
      .http()
      .get(`/dashboards/${r.body.id}/dados`)
      .query({ de: '2026-12', ate: '2026-10' })
      .set('Authorization', ana)
      .expect(400);
  });

  it('widgets: POST, PATCH, PUT posicoes, DELETE; consulta de arquivo = 422', async () => {
    const r = await t
      .http()
      .post('/dashboards')
      .set('Authorization', ana)
      .send({ nome: 'Grade' })
      .expect(201);
    const base = `/dashboards/${r.body.id}/widgets`;
    const w = await t
      .http()
      .post(base)
      .set('Authorization', ana)
      .send({ ferramenta: 'gastos_por_periodo', argumentos: { agrupar: 'mes' }, titulo: 'Mês' })
      .expect(201);
    expect(w.body).toMatchObject({ titulo: 'Mês', argumentos: { agrupar: 'mes' } });
    await t
      .http()
      .post(base)
      .set('Authorization', ana)
      .send({ ferramenta: 'gerar_grafico' })
      .expect(422);
    await t
      .http()
      .patch(`${base}/${w.body.id}`)
      .set('Authorization', ana)
      .send({ titulo: 'Mês a mês' })
      .expect(200);
    const p = await t
      .http()
      .put(`${base}/posicoes`)
      .set('Authorization', ana)
      .send({ posicoes: [{ id: w.body.id, posicao: { x: 6, y: 0, w: 6, h: 6 } }] })
      .expect(200);
    expect(p.body).toEqual({ alterados: 1 });
    await t
      .http()
      .put(`${base}/posicoes`)
      .set('Authorization', ana)
      .send({ posicoes: [{ id: w.body.id, posicao: { x: 8, y: 0, w: 6, h: 6 } }] })
      .expect(400);
    await t.http().delete(`${base}/${w.body.id}`).set('Authorization', ana).expect(204);
    await t.http().delete(`/dashboards/${r.body.id}`).set('Authorization', ana).expect(204);
    await t.http().get(`/dashboards/${r.body.id}`).set('Authorization', ana).expect(404);
  });

  it('POST fixar: sem dashboard cria "Meu painel" e devolve o widget', async () => {
    const r = await t
      .http()
      .post('/dashboards/fixar')
      .set('Authorization', gil)
      .send({ ferramenta: 'gastos_por_periodo', argumentos: { de: '2026-10' } })
      .expect(201);
    expect(r.body).toMatchObject({
      dashboard: { nome: 'Meu painel', proprio: true },
      widget: { ferramenta: 'gastos_por_periodo', argumentos: { de: '2026-10' }, kind: 'bars' },
    });
    expect(t.auditoria.registrar.mock.calls.map((c) => c[0].acao)).toEqual([
      'dashboard.criado',
      'dashboard_widget.criado',
    ]);
  });
});
