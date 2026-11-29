import { MAX_DASHBOARDS, MAX_WIDGETS_DASHBOARD } from '@frota/domain';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardsRepositorioFalso, mcpDeTeste } from '../__fixtures__/dashboards';
import {
  AGORA,
  CONDUTOR,
  DIRETORIA,
  F_SINOP,
  F_SORRISO,
  FROTA,
  GESTOR,
  sessao,
} from '../__fixtures__/mcp';
import type { AuditoriaService } from '../core/auditoria.service';
import { SERVICO } from '../auth/usuario-atual';
import {
  DashboardsService,
  MSG_LIMITE,
  MSG_LIMITE_DADOS,
  MSG_LIMITE_WIDGETS,
  MSG_NAO_ACHOU,
  MSG_NAO_VIRA_WIDGET,
  MSG_NOME_REPETIDO,
  MSG_SEM_PERFIL,
  MSG_SEM_VISUAL,
  MSG_SO_DONO,
  msgSemConsulta,
  pessoaDoDashboard,
} from './dashboards.service';

const OUTRO_GESTOR = sessao('gestor_filial', {
  usuarioId: '00000000-0000-4000-8000-0000000000a2',
  logtoId: 'sub-outro-gestor',
  filialId: F_SORRISO,
});

function montar() {
  const repo = new DashboardsRepositorioFalso();
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const service = new DashboardsService(
    repo,
    mcpDeTeste(),
    auditoria as unknown as AuditoriaService,
  );
  return { repo, auditoria, service };
}

describe('pessoaDoDashboard', () => {
  it('pessoa com papel de gestão (sessão ou delegado); serviço e condutor = 403', () => {
    expect(pessoaDoDashboard(GESTOR)).toBe(GESTOR.usuarioId);
    expect(pessoaDoDashboard({ ...FROTA, delegado: false })).toBe(FROTA.usuarioId);
    expect(() => pessoaDoDashboard(SERVICO)).toThrow(MSG_SEM_PERFIL);
    expect(() => pessoaDoDashboard(CONDUTOR)).toThrow(MSG_SEM_PERFIL);
    expect(() => pessoaDoDashboard({ ...FROTA, usuarioId: null })).toThrow(MSG_SEM_PERFIL);
  });
});

describe('DashboardsService', () => {
  let t: ReturnType<typeof montar>;
  beforeEach(() => {
    t = montar();
  });

  it('cria com widgets: kind do catálogo, título padrão, posições sem sobrepor; audita', async () => {
    const d = await t.service.criar(
      {
        nome: 'Semana',
        compartilhadoCom: [],
        widgets: [
          { ferramenta: 'gastos_por_periodo', argumentos: { agrupar: 'filial' } },
          { ferramenta: 'gastos_por_periodo', argumentos: {}, titulo: 'Diesel' },
        ],
      },
      FROTA,
    );
    expect(d.proprio).toBe(true);
    expect(d).not.toHaveProperty('usuarioId');
    expect(d.widgets.map((w) => [w.kind, w.titulo, w.posicao])).toEqual([
      ['bars', 'Gastos por período', { x: 0, y: 0, w: 6, h: 10 }],
      ['bars', 'Diesel', { x: 6, y: 0, w: 6, h: 10 }],
    ]);
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'dashboard.criado',
        entidade: 'dashboard',
        entidadeId: d.id,
        atorId: FROTA.logtoId,
        dados: expect.objectContaining({ nome: 'Semana', delegado: true }),
      }),
    );
  });

  it('consulta fora do perfil, arquivo e argumento inválido não viram widget', async () => {
    const criar = (ferramenta: string, argumentos: Record<string, unknown> = {}) =>
      t.service.criar(
        { nome: 'X', compartilhadoCom: [], widgets: [{ ferramenta, argumentos }] },
        GESTOR,
      );
    await expect(criar('ranking_filiais')).rejects.toThrow(msgSemConsulta('ranking_filiais'));
    await expect(criar('nao_existe')).rejects.toThrow(msgSemConsulta('nao_existe'));
    await expect(criar('gerar_grafico')).rejects.toThrow(MSG_NAO_VIRA_WIDGET);
    const erro = await criar('gastos_por_periodo', { filial_id: 'sinop' }).catch((e) => e);
    expect(erro.getStatus()).toBe(400);
    expect(erro.getResponse().erros[0].campo).toBe('widgets.0.argumentos.filial_id');
    expect(t.repo.dashboards).toEqual([]);
  });

  it('nome repetido (sem caixa) = 409; limite de dashboards = 422', async () => {
    await t.service.criar({ nome: 'Semana', compartilhadoCom: [], widgets: [] }, FROTA);
    await expect(
      t.service.criar({ nome: 'SEMANA', compartilhadoCom: [], widgets: [] }, FROTA),
    ).rejects.toThrow(MSG_NOME_REPETIDO);
    // outra pessoa pode usar o mesmo nome
    await t.service.criar({ nome: 'Semana', compartilhadoCom: [], widgets: [] }, GESTOR);
    for (let i = 1; i < MAX_DASHBOARDS; i++) {
      await t.service.criar({ nome: `D${i}`, compartilhadoCom: [], widgets: [] }, FROTA);
    }
    await expect(
      t.service.criar({ nome: 'Mais um', compartilhadoCom: [], widgets: [] }, FROTA),
    ).rejects.toThrow(MSG_LIMITE);
  });

  it('compartilhado: quem tem o papel vê (proprio = false) e não edita; outro papel não vê', async () => {
    const d = await t.service.criar(
      {
        nome: 'Da frota',
        compartilhadoCom: ['gestor_filial'],
        widgets: [{ ferramenta: 'gastos_por_periodo', argumentos: {} }],
      },
      FROTA,
    );
    const lista = await t.service.listar(GESTOR);
    expect(lista.map((x) => [x.nome, x.proprio, x.totalWidgets])).toEqual([['Da frota', false, 1]]);
    expect((await t.service.obter(d.id, GESTOR)).proprio).toBe(false);
    await expect(t.service.obter(d.id, DIRETORIA)).rejects.toThrow(MSG_NAO_ACHOU);
    await expect(t.service.atualizar(d.id, { nome: 'Meu' }, GESTOR)).rejects.toThrow(MSG_SO_DONO);
    await expect(t.service.apagar(d.id, GESTOR)).rejects.toThrow(MSG_SO_DONO);
    await expect(
      t.service.adicionarWidget(d.id, { ferramenta: 'gastos_por_periodo', argumentos: {} }, GESTOR),
    ).rejects.toThrow(MSG_SO_DONO);
    await expect(
      t.service.salvarPosicoes(
        d.id,
        { posicoes: [{ id: d.widgets[0]!.id, posicao: { x: 0, y: 0, w: 1, h: 1 } }] },
        GESTOR,
      ),
    ).rejects.toThrow(MSG_SO_DONO);
    await expect(t.service.apagarWidget(d.id, d.widgets[0]!.id, GESTOR)).rejects.toThrow(
      MSG_SO_DONO,
    );
  });

  it('dados: cada um vê o próprio escopo, inclusive no compartilhado; filtros da tela valem', async () => {
    const d = await t.service.criar(
      {
        nome: 'Rede',
        compartilhadoCom: ['gestor_filial'],
        widgets: [
          { ferramenta: 'gastos_por_periodo', argumentos: { filial_id: F_SORRISO } },
          { ferramenta: 'ranking_filiais', argumentos: {} },
        ],
      },
      FROTA,
    );
    const [gasto, ranking] = d.widgets;

    const daFrota = await t.service.dados(d.id, {}, FROTA, AGORA);
    expect(daFrota.dashboardId).toBe(d.id);
    expect(daFrota.widgets[0]).toMatchObject({
      id: gasto!.id,
      ok: true,
      artefato: { bars: [{ label: `filial:${F_SORRISO}` }] },
    });
    expect(daFrota.widgets[1]).toMatchObject({ id: ranking!.id, ok: true });

    // o gestor de Sinop abre o mesmo dashboard: só Sinop, e o ranking não é do perfil dele
    const doGestor = await t.service.dados(d.id, {}, GESTOR, AGORA);
    expect(doGestor.widgets[0]).toMatchObject({
      ok: true,
      artefato: { bars: [{ label: `filial:${F_SINOP}` }] },
    });
    expect(doGestor.widgets[1]).toEqual({
      id: ranking!.id,
      ok: false,
      erro: { categoria: 'UNAUTHORIZED', mensagem: 'Consulta fora do seu perfil.' },
    });
    expect(JSON.stringify(doGestor)).not.toContain(F_SORRISO);

    // filtro global + período da tela
    const filtrado = await t.service.dados(
      d.id,
      { filialId: F_SINOP, de: '2026-09', ate: '2026-10' },
      FROTA,
      AGORA,
    );
    expect(filtrado.widgets[0]).toMatchObject({
      artefato: {
        bars: [{ label: `filial:${F_SINOP}` }],
        period: { from: '2026-09', to: '2026-10' },
      },
    });
    // quem não vê o dashboard não roda nada
    await expect(t.service.dados(d.id, {}, DIRETORIA, AGORA)).rejects.toThrow(MSG_NAO_ACHOU);
  });

  it('tipo de gráfico (#134): grava em barras/séries, vai no artefato e troca pelo dono', async () => {
    const d = await t.service.criar(
      {
        nome: 'Tipos',
        compartilhadoCom: ['gestor_filial'],
        widgets: [
          { ferramenta: 'gastos_por_periodo', argumentos: {}, visual: 'donut' },
          // tabela não tem tipo de gráfico: o pedido não grava
          { ferramenta: 'ranking_filiais', argumentos: {}, visual: 'pizza' },
        ],
      },
      FROTA,
    );
    const [gasto, ranking] = d.widgets;
    expect([gasto!.visual, ranking!.visual]).toEqual(['donut', null]);
    const dados = await t.service.dados(d.id, {}, FROTA, AGORA);
    expect(dados.widgets[0]).toMatchObject({
      ok: true,
      artefato: { kind: 'bars', visual: 'donut' },
    });
    expect(dados.widgets[1]).toMatchObject({ ok: true, artefato: { kind: 'report' } });
    expect(dados.widgets[1]).not.toHaveProperty('artefato.visual');

    expect(
      await t.service.atualizarWidget(d.id, gasto!.id, { visual: 'radar' }, FROTA),
    ).toMatchObject({ visual: 'radar' });
    expect(t.auditoria.registrar).toHaveBeenLastCalledWith(
      expect.objectContaining({
        acao: 'dashboard_widget.atualizado',
        dados: expect.objectContaining({ visual: 'radar' }),
      }),
    );
    expect(
      (await t.service.atualizarWidget(d.id, gasto!.id, { visual: null }, FROTA)).visual,
    ).toBeNull();
    await expect(
      t.service.atualizarWidget(d.id, ranking!.id, { visual: 'pizza' }, FROTA),
    ).rejects.toThrow(MSG_SEM_VISUAL);
    // compartilhado: quem só vê não grava o tipo
    await expect(
      t.service.atualizarWidget(d.id, gasto!.id, { visual: 'pizza' }, GESTOR),
    ).rejects.toThrow(MSG_SO_DONO);

    const f = await t.service.fixar(
      { ferramenta: 'gastos_por_periodo', argumentos: {}, visual: 'area', dashboardId: d.id },
      FROTA,
    );
    expect(f.widget.visual).toBe('area');
    expect(t.auditoria.registrar).toHaveBeenLastCalledWith(
      expect.objectContaining({
        acao: 'dashboard_widget.criado',
        dados: expect.objectContaining({ visual: 'area' }),
      }),
    );
  });

  it('dados: 20 aberturas por minuto por pessoa', async () => {
    const d = await t.service.criar({ nome: 'X', compartilhadoCom: [], widgets: [] }, FROTA);
    for (let i = 0; i < 20; i++) await t.service.dados(d.id, {}, FROTA, AGORA);
    await expect(t.service.dados(d.id, {}, FROTA, AGORA)).rejects.toThrow(MSG_LIMITE_DADOS);
    await expect(
      t.service.dados(d.id, {}, FROTA, new Date(AGORA.getTime() + 60_001)),
    ).resolves.toBeTruthy();
  });

  it('fixar: sem dashboard cria "Meu painel"; depois usa o mais recente; com id, o indicado', async () => {
    const a = await t.service.fixar({ ferramenta: 'gastos_por_periodo', argumentos: {} }, GESTOR);
    expect(a.dashboard).toMatchObject({ nome: 'Meu painel', proprio: true });
    expect(a.widget.kind).toBe('bars');
    const b = await t.service.fixar(
      { ferramenta: 'gastos_por_periodo', argumentos: { agrupar: 'mes' }, titulo: 'Mês a mês' },
      GESTOR,
    );
    expect(b.dashboard.id).toBe(a.dashboard.id);
    expect(b.widget.posicao).toEqual({ x: 6, y: 0, w: 6, h: 10 });
    const outro = await t.service.criar(
      { nome: 'Outro', compartilhadoCom: [], widgets: [] },
      GESTOR,
    );
    const c = await t.service.fixar(
      { ferramenta: 'gastos_por_periodo', argumentos: {}, dashboardId: a.dashboard.id },
      GESTOR,
    );
    expect(c.dashboard.id).toBe(a.dashboard.id);
    expect(c.dashboard.id).not.toBe(outro.id);
    const acoes = t.auditoria.registrar.mock.calls.map((x) => x[0].acao);
    expect(acoes.filter((x) => x === 'dashboard_widget.criado')).toHaveLength(3);
  });

  it('fixar: consulta ruim não cria nada; dashboard de outra pessoa não é destino', async () => {
    await expect(
      t.service.fixar({ ferramenta: 'gerar_grafico', argumentos: {} }, GESTOR),
    ).rejects.toThrow(MSG_NAO_VIRA_WIDGET);
    expect(t.repo.dashboards).toEqual([]);
    const meu = await t.service.criar(
      { nome: 'Meu painel', compartilhadoCom: [], widgets: [] },
      GESTOR,
    );
    await expect(
      t.service.fixar(
        { ferramenta: 'gastos_por_periodo', argumentos: {}, dashboardId: meu.id },
        OUTRO_GESTOR,
      ),
    ).rejects.toThrow(MSG_NAO_ACHOU);
    await t.service.apagar(meu.id, GESTOR);
  });

  it('limite de widgets por dashboard = 422', async () => {
    const d = await t.service.criar({ nome: 'Cheio', compartilhadoCom: [], widgets: [] }, FROTA);
    for (let i = 0; i < MAX_WIDGETS_DASHBOARD; i++) {
      await t.service.adicionarWidget(
        d.id,
        { ferramenta: 'gastos_por_periodo', argumentos: {} },
        FROTA,
      );
    }
    await expect(
      t.service.adicionarWidget(d.id, { ferramenta: 'gastos_por_periodo', argumentos: {} }, FROTA),
    ).rejects.toThrow(MSG_LIMITE_WIDGETS);
  });

  it('renomeia, compartilha, move, edita e apaga widget e dashboard, sempre auditando', async () => {
    const d = await t.service.criar(
      {
        nome: 'A',
        compartilhadoCom: [],
        widgets: [{ ferramenta: 'gastos_por_periodo', argumentos: {} }],
      },
      FROTA,
    );
    const w = d.widgets[0]!;
    expect(
      await t.service.atualizar(d.id, { nome: 'B', compartilhadoCom: ['diretoria'] }, FROTA),
    ).toMatchObject({ nome: 'B', compartilhadoCom: ['diretoria'] });
    await t.service.criar({ nome: 'C', compartilhadoCom: [], widgets: [] }, FROTA);
    await expect(t.service.atualizar(d.id, { nome: 'c' }, FROTA)).rejects.toThrow(
      MSG_NOME_REPETIDO,
    );
    expect(
      await t.service.salvarPosicoes(
        d.id,
        {
          posicoes: [
            { id: w.id, posicao: { x: 2, y: 1, w: 4, h: 4 } },
            { id: '00000000-0000-4000-8000-999999999999', posicao: { x: 0, y: 0, w: 1, h: 1 } },
          ],
        },
        FROTA,
      ),
    ).toEqual({ alterados: 1 });
    expect(
      await t.service.atualizarWidget(d.id, w.id, { titulo: 'Gasto da rede' }, FROTA),
    ).toMatchObject({ titulo: 'Gasto da rede', posicao: { x: 2, y: 1, w: 4, h: 4 } });
    await expect(
      t.service.atualizarWidget(
        d.id,
        '00000000-0000-4000-8000-999999999999',
        { titulo: 'x' },
        FROTA,
      ),
    ).rejects.toThrow('Widget não encontrado.');
    await t.service.apagarWidget(d.id, w.id, FROTA);
    await expect(t.service.apagarWidget(d.id, w.id, FROTA)).rejects.toThrow(
      'Widget não encontrado.',
    );
    await t.service.apagar(d.id, FROTA);
    await expect(t.service.obter(d.id, FROTA)).rejects.toThrow(MSG_NAO_ACHOU);
    expect(t.auditoria.registrar.mock.calls.map((x) => x[0].acao)).toEqual([
      'dashboard.criado',
      'dashboard.atualizado',
      'dashboard.criado',
      'dashboard.posicoes_alteradas',
      'dashboard_widget.atualizado',
      'dashboard_widget.apagado',
      'dashboard.apagado',
    ]);
  });
});
