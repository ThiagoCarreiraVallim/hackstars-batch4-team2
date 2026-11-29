// Repositório de dashboards em memória e um McpService dublê com duas consultas (#107).
import {
  LAYOUT_PADRAO,
  type PapelDashboard,
  type PosicaoWidget,
  type VisualGrafico,
} from '@frota/domain';
import { z } from 'zod';
import type { Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import { DashboardsRepositorio, type DashboardResumo } from '../dashboards/dashboards.repositorio';
import type {
  Dashboard,
  DashboardComWidgets,
  Widget,
  WidgetParaGravar,
} from '../dashboards/dashboards.schema';
import { areaEntrada, ferramenta, periodoEntrada } from '../mcp/ferramenta';
import { McpService } from '../mcp/mcp.service';

let seq = 0;
const novoId = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;

export class DashboardsRepositorioFalso extends DashboardsRepositorio {
  dashboards: Dashboard[] = [];
  widgets: Widget[] = [];
  private relogio = Date.parse('2026-11-01T12:00:00Z');
  private agora = () => new Date((this.relogio += 1000));

  limpar() {
    this.dashboards.length = 0;
    this.widgets.length = 0;
  }

  private comWidgets(d: Dashboard): DashboardComWidgets {
    const widgets = this.widgets
      .filter((w) => w.dashboardId === d.id)
      .sort((a, b) => a.posicao.y - b.posicao.y || a.posicao.x - b.posicao.x);
    return { ...d, widgets };
  }

  private tocar(id: string) {
    const d = this.dashboards.find((x) => x.id === id);
    if (d) d.atualizadoEm = this.agora();
  }

  async listarVisiveis(usuarioId: string, papeis: readonly string[]): Promise<DashboardResumo[]> {
    return this.dashboards
      .filter(
        (d) => d.usuarioId === usuarioId || d.compartilhadoCom.some((p) => papeis.includes(p)),
      )
      .sort((a, b) => b.atualizadoEm.getTime() - a.atualizadoEm.getTime())
      .map((d) => ({
        ...d,
        totalWidgets: this.widgets.filter((w) => w.dashboardId === d.id).length,
      }));
  }

  async porId(id: string) {
    const d = this.dashboards.find((x) => x.id === id);
    return d ? this.comWidgets(d) : null;
  }

  async contarDoDono(usuarioId: string) {
    return this.dashboards.filter((d) => d.usuarioId === usuarioId).length;
  }

  async nomeEmUso(usuarioId: string, nome: string, excetoId?: string) {
    return this.dashboards.some(
      (d) =>
        d.usuarioId === usuarioId &&
        d.id !== excetoId &&
        d.nome.toLowerCase() === nome.toLowerCase(),
    );
  }

  async maisRecenteDoDono(usuarioId: string) {
    const [d] = (await this.listarVisiveis(usuarioId, [])).filter((x) => x.usuarioId === usuarioId);
    if (!d) return null;
    const { totalWidgets: _t, ...resto } = d;
    return resto;
  }

  async criar(
    usuarioId: string,
    dados: { nome: string; compartilhadoCom: PapelDashboard[] },
    widgets: WidgetParaGravar[],
  ) {
    const agora = this.agora();
    const d: Dashboard = {
      id: novoId(),
      usuarioId,
      ...dados,
      layout: LAYOUT_PADRAO,
      criadoEm: agora,
      atualizadoEm: agora,
    };
    this.dashboards.push(d);
    for (const w of widgets) await this.adicionarWidget(d.id, w);
    return this.comWidgets(d);
  }

  async atualizar(id: string, dados: { nome?: string; compartilhadoCom?: PapelDashboard[] }) {
    const d = this.dashboards.find((x) => x.id === id);
    if (!d) return null;
    Object.assign(d, dados, { atualizadoEm: this.agora() });
    return { ...d };
  }

  async apagar(id: string) {
    const i = this.dashboards.findIndex((x) => x.id === id);
    if (i < 0) return false;
    this.dashboards.splice(i, 1);
    this.widgets = this.widgets.filter((w) => w.dashboardId !== id);
    return true;
  }

  async adicionarWidget(dashboardId: string, w: WidgetParaGravar) {
    const agora = this.agora();
    const widget: Widget = {
      id: novoId(),
      dashboardId,
      ...w,
      criadoEm: agora,
      atualizadoEm: agora,
    };
    this.widgets.push(widget);
    this.tocar(dashboardId);
    return widget;
  }

  async atualizarWidget(
    dashboardId: string,
    widgetId: string,
    dados: { titulo?: string; posicao?: PosicaoWidget; visual?: VisualGrafico | null },
  ) {
    const w = this.widgets.find((x) => x.id === widgetId && x.dashboardId === dashboardId);
    if (!w) return null;
    Object.assign(w, dados, { atualizadoEm: this.agora() });
    this.tocar(dashboardId);
    return { ...w };
  }

  async apagarWidget(dashboardId: string, widgetId: string) {
    const i = this.widgets.findIndex((x) => x.id === widgetId && x.dashboardId === dashboardId);
    if (i < 0) return false;
    this.widgets.splice(i, 1);
    this.tocar(dashboardId);
    return true;
  }

  async salvarPosicoes(dashboardId: string, posicoes: { id: string; posicao: PosicaoWidget }[]) {
    let n = 0;
    for (const p of posicoes) {
      const w = this.widgets.find((x) => x.id === p.id && x.dashboardId === dashboardId);
      if (w) {
        w.posicao = p.posicao;
        n++;
      }
    }
    if (n) this.tocar(dashboardId);
    return n;
  }
}

/** Gasto por filial: devolve a área e o período que recebeu (para conferir os filtros). */
export const GASTOS = ferramenta({
  nome: 'gastos_por_periodo',
  titulo: 'Gastos por período',
  descricao: 'Gastos.',
  entrada: z.object({
    ...periodoEntrada,
    ...areaEntrada,
    agrupar: z.enum(['filial', 'mes']).optional(),
  }),
  artefato: 'bars',
  escopos: ['painel:ler'],
  async executar(args, { usuario }) {
    // o C4 da sessão: o gestor de filial só vê a própria filial
    const filial = usuario.filialId ?? args.filialId ?? 'todas';
    return {
      resumo: 'ok',
      artefato: {
        kind: 'bars',
        title: 'Gastos',
        unit: 'centavos',
        bars: [{ label: `filial:${filial}`, value: 100 }],
        ...(args.de ? { period: { from: args.de, to: args.ate ?? args.de } } : {}),
      },
    };
  },
});

/** Só gestão de frota e diretoria (como o ranking do catálogo). */
export const RANKING = ferramenta({
  nome: 'ranking_filiais',
  titulo: 'Ranking das filiais',
  descricao: 'Ranking.',
  entrada: z.object({ ...periodoEntrada }),
  artefato: 'report',
  escopos: ['painel:ler'],
  permite: (u: Autenticado) => u.papeis.some((p) => p === 'gestao_frota' || p === 'diretoria'),
  async executar() {
    return {
      resumo: 'ok',
      artefato: {
        kind: 'report',
        title: 'Ranking',
        columns: [{ key: 'f', label: 'Filial' }],
        rows: [],
      },
    };
  },
});

export const GRAFICO = ferramenta({
  nome: 'gerar_grafico',
  titulo: 'Gráfico',
  descricao: 'PNG.',
  entrada: z.object({}),
  artefato: 'file',
  escopos: ['painel:ler'],
  async executar() {
    throw new Error('não deveria rodar');
  },
});

export function mcpDeTeste() {
  return new McpService([GASTOS, RANKING, GRAFICO], {
    registrar: async () => {},
  } as unknown as AuditoriaService);
}
