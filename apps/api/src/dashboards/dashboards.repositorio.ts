import {
  LAYOUT_PADRAO,
  layoutDashboardSchema,
  type KindWidget,
  type PapelDashboard,
  type PosicaoWidget,
  type VisualGrafico,
} from '@frota/domain';
import { dashboardWidgets, dashboards, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import { DB } from '../core/tokens';
import type { Dashboard, DashboardComWidgets, Widget, WidgetParaGravar } from './dashboards.schema';

export interface DashboardResumo extends Dashboard {
  totalWidgets: number;
}

/**
 * Dashboards e widgets. Quem pode ver ou editar é regra do service; aqui, a leitura por id não
 * filtra o dono (o compartilhado é de outra pessoa) e toda escrita de widget recebe o dashboard.
 */
export abstract class DashboardsRepositorio {
  /** Os da pessoa e os compartilhados com algum dos papéis dela; mais recente primeiro. */
  abstract listarVisiveis(usuarioId: string, papeis: readonly string[]): Promise<DashboardResumo[]>;
  abstract porId(id: string): Promise<DashboardComWidgets | null>;
  abstract contarDoDono(usuarioId: string): Promise<number>;
  /** Já existe outro dashboard do dono com este nome (sem diferenciar maiúsculas). */
  abstract nomeEmUso(usuarioId: string, nome: string, excetoId?: string): Promise<boolean>;
  /** O próprio mais recente (destino do "fixar no painel" sem dashboard escolhido). */
  abstract maisRecenteDoDono(usuarioId: string): Promise<Dashboard | null>;
  /** Dashboard e widgets numa transação. */
  abstract criar(
    usuarioId: string,
    dados: { nome: string; compartilhadoCom: PapelDashboard[] },
    widgets: WidgetParaGravar[],
  ): Promise<DashboardComWidgets>;
  abstract atualizar(
    id: string,
    dados: { nome?: string; compartilhadoCom?: PapelDashboard[] },
  ): Promise<Dashboard | null>;
  abstract apagar(id: string): Promise<boolean>;
  abstract adicionarWidget(dashboardId: string, w: WidgetParaGravar): Promise<Widget>;
  abstract atualizarWidget(
    dashboardId: string,
    widgetId: string,
    dados: { titulo?: string; posicao?: PosicaoWidget; visual?: VisualGrafico | null },
  ): Promise<Widget | null>;
  abstract apagarWidget(dashboardId: string, widgetId: string): Promise<boolean>;
  /** Grava as posições numa transação; devolve quantos widgets do dashboard mudaram. */
  abstract salvarPosicoes(
    dashboardId: string,
    posicoes: { id: string; posicao: PosicaoWidget }[],
  ): Promise<number>;
}

const colunasDashboard = {
  id: dashboards.id,
  usuarioId: dashboards.usuarioId,
  nome: dashboards.nome,
  compartilhadoCom: dashboards.compartilhadoCom,
  layout: dashboards.layout,
  criadoEm: dashboards.criadoEm,
  atualizadoEm: dashboards.atualizadoEm,
};

const colunasWidget = {
  id: dashboardWidgets.id,
  dashboardId: dashboardWidgets.dashboardId,
  ferramenta: dashboardWidgets.ferramenta,
  argumentos: dashboardWidgets.argumentos,
  kind: dashboardWidgets.kind,
  titulo: dashboardWidgets.titulo,
  visual: dashboardWidgets.visual,
  x: dashboardWidgets.x,
  y: dashboardWidgets.y,
  w: dashboardWidgets.w,
  h: dashboardWidgets.h,
  criadoEm: dashboardWidgets.criadoEm,
  atualizadoEm: dashboardWidgets.atualizadoEm,
};

type LinhaDashboard = {
  [K in keyof typeof colunasDashboard]: (typeof colunasDashboard)[K]['_']['data'];
};
type LinhaWidget = Omit<
  { [K in keyof typeof colunasWidget]: (typeof colunasWidget)[K]['_']['data'] },
  'visual'
> & { visual: string | null };

export function paraDashboard(l: LinhaDashboard): Dashboard {
  const layout = layoutDashboardSchema.safeParse(l.layout);
  return {
    ...l,
    compartilhadoCom: l.compartilhadoCom as PapelDashboard[],
    layout: layout.success ? layout.data : LAYOUT_PADRAO,
  };
}

export function paraWidget(l: LinhaWidget): Widget {
  const { x, y, w, h, kind, visual, ...resto } = l;
  return {
    ...resto,
    kind: kind as KindWidget,
    // o CHECK do banco garante a lista (#134)
    visual: (visual ?? null) as VisualGrafico | null,
    posicao: { x, y, w, h },
  };
}

const valoresWidget = (dashboardId: string, w: WidgetParaGravar) => ({
  dashboardId,
  ferramenta: w.ferramenta,
  argumentos: w.argumentos,
  kind: w.kind,
  titulo: w.titulo,
  visual: w.visual,
  ...w.posicao,
});

const ordemWidgets = [
  asc(dashboardWidgets.y),
  asc(dashboardWidgets.x),
  asc(dashboardWidgets.criadoEm),
];

@Injectable()
export class DashboardsRepositorioDrizzle extends DashboardsRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async listarVisiveis(usuarioId: string, papeis: readonly string[]) {
    const total = this.db
      .select({ dashboardId: dashboardWidgets.dashboardId, n: count().as('n') })
      .from(dashboardWidgets)
      .groupBy(dashboardWidgets.dashboardId)
      .as('total');
    const compartilhado = papeis.length
      ? sql`${dashboards.compartilhadoCom} && ${sql.param(papeis)}::papel[]`
      : undefined;
    const linhas = await this.db
      .select({ ...colunasDashboard, totalWidgets: total.n })
      .from(dashboards)
      .leftJoin(total, eq(total.dashboardId, dashboards.id))
      .where(or(eq(dashboards.usuarioId, usuarioId), compartilhado))
      .orderBy(desc(dashboards.atualizadoEm), desc(dashboards.criadoEm));
    return linhas.map(({ totalWidgets, ...l }) => ({
      ...paraDashboard(l),
      totalWidgets: Number(totalWidgets ?? 0),
    }));
  }

  async porId(id: string) {
    const [l] = await this.db
      .select(colunasDashboard)
      .from(dashboards)
      .where(eq(dashboards.id, id));
    if (!l) return null;
    const widgets = await this.db
      .select(colunasWidget)
      .from(dashboardWidgets)
      .where(eq(dashboardWidgets.dashboardId, id))
      .orderBy(...ordemWidgets);
    return { ...paraDashboard(l), widgets: widgets.map(paraWidget) };
  }

  async contarDoDono(usuarioId: string) {
    const [l] = await this.db
      .select({ n: count() })
      .from(dashboards)
      .where(eq(dashboards.usuarioId, usuarioId));
    return Number(l?.n ?? 0);
  }

  async nomeEmUso(usuarioId: string, nome: string, excetoId?: string) {
    const [l] = await this.db
      .select({ id: dashboards.id })
      .from(dashboards)
      .where(
        and(
          eq(dashboards.usuarioId, usuarioId),
          sql`lower(${dashboards.nome}) = lower(${nome})`,
          excetoId ? ne(dashboards.id, excetoId) : undefined,
        ),
      )
      .limit(1);
    return !!l;
  }

  async maisRecenteDoDono(usuarioId: string) {
    const [l] = await this.db
      .select(colunasDashboard)
      .from(dashboards)
      .where(eq(dashboards.usuarioId, usuarioId))
      .orderBy(desc(dashboards.atualizadoEm), desc(dashboards.criadoEm))
      .limit(1);
    return l ? paraDashboard(l) : null;
  }

  async criar(
    usuarioId: string,
    dados: { nome: string; compartilhadoCom: PapelDashboard[] },
    widgets: WidgetParaGravar[],
  ) {
    return this.db.transaction(async (tx) => {
      const [d] = await tx
        .insert(dashboards)
        .values({ usuarioId, ...dados, layout: LAYOUT_PADRAO })
        .returning(colunasDashboard);
      const criados = widgets.length
        ? await tx
            .insert(dashboardWidgets)
            .values(widgets.map((w) => valoresWidget(d!.id, w)))
            .returning(colunasWidget)
        : [];
      return { ...paraDashboard(d!), widgets: criados.map(paraWidget) };
    });
  }

  async atualizar(id: string, dados: { nome?: string; compartilhadoCom?: PapelDashboard[] }) {
    const [l] = await this.db
      .update(dashboards)
      .set({
        ...(dados.nome !== undefined ? { nome: dados.nome } : {}),
        ...(dados.compartilhadoCom !== undefined
          ? { compartilhadoCom: dados.compartilhadoCom }
          : {}),
        atualizadoEm: new Date(),
      })
      .where(eq(dashboards.id, id))
      .returning(colunasDashboard);
    return l ? paraDashboard(l) : null;
  }

  async apagar(id: string) {
    const linhas = await this.db
      .delete(dashboards)
      .where(eq(dashboards.id, id))
      .returning({ id: dashboards.id });
    return linhas.length > 0;
  }

  private tocar(tx: Pick<Db, 'update'>, dashboardId: string) {
    return tx
      .update(dashboards)
      .set({ atualizadoEm: new Date() })
      .where(eq(dashboards.id, dashboardId));
  }

  async adicionarWidget(dashboardId: string, w: WidgetParaGravar) {
    return this.db.transaction(async (tx) => {
      const [l] = await tx
        .insert(dashboardWidgets)
        .values(valoresWidget(dashboardId, w))
        .returning(colunasWidget);
      await this.tocar(tx, dashboardId);
      return paraWidget(l!);
    });
  }

  async atualizarWidget(
    dashboardId: string,
    widgetId: string,
    dados: { titulo?: string; posicao?: PosicaoWidget; visual?: VisualGrafico | null },
  ) {
    return this.db.transaction(async (tx) => {
      const [l] = await tx
        .update(dashboardWidgets)
        .set({
          ...(dados.titulo !== undefined ? { titulo: dados.titulo } : {}),
          ...(dados.visual !== undefined ? { visual: dados.visual } : {}),
          ...(dados.posicao ?? {}),
          atualizadoEm: new Date(),
        })
        .where(
          and(eq(dashboardWidgets.dashboardId, dashboardId), eq(dashboardWidgets.id, widgetId)),
        )
        .returning(colunasWidget);
      if (l) await this.tocar(tx, dashboardId);
      return l ? paraWidget(l) : null;
    });
  }

  async apagarWidget(dashboardId: string, widgetId: string) {
    return this.db.transaction(async (tx) => {
      const linhas = await tx
        .delete(dashboardWidgets)
        .where(
          and(eq(dashboardWidgets.dashboardId, dashboardId), eq(dashboardWidgets.id, widgetId)),
        )
        .returning({ id: dashboardWidgets.id });
      if (linhas.length) await this.tocar(tx, dashboardId);
      return linhas.length > 0;
    });
  }

  async salvarPosicoes(dashboardId: string, posicoes: { id: string; posicao: PosicaoWidget }[]) {
    return this.db.transaction(async (tx) => {
      const ids = posicoes.map((p) => p.id);
      const existentes = await tx
        .select({ id: dashboardWidgets.id })
        .from(dashboardWidgets)
        .where(
          and(eq(dashboardWidgets.dashboardId, dashboardId), inArray(dashboardWidgets.id, ids)),
        );
      const validos = new Set(existentes.map((e) => e.id));
      const agora = new Date();
      for (const p of posicoes) {
        if (!validos.has(p.id)) continue;
        await tx
          .update(dashboardWidgets)
          .set({ ...p.posicao, atualizadoEm: agora })
          .where(and(eq(dashboardWidgets.dashboardId, dashboardId), eq(dashboardWidgets.id, p.id)));
      }
      if (validos.size) await this.tocar(tx, dashboardId);
      return validos.size;
    });
  }
}
