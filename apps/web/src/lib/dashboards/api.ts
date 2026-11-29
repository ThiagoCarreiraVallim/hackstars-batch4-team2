// Cliente dos dashboards (#107) no servidor do web: o token do Logto não vai ao navegador. Tudo
// que volta da API passa pelo zod (R7). `GET /dashboards/:id/dados` sai fora do interceptor da
// API: o artefato vem como no evento `artifact` do assistente e um widget fora do contrato vira
// erro só dele, sem derrubar a tela.
import {
  KINDS_WIDGET,
  PAPEIS_DASHBOARD,
  VISUAIS_GRAFICO,
  dadosWidgetSchema,
  layoutDashboardSchema,
  LAYOUT_PADRAO,
  type DadosWidget,
  type PosicaoWidget,
  type VisualGrafico,
} from '@frota/domain';
import { z } from 'zod';
import { ApiError, mensagemDeErro } from '../usuarios/api';

export { ApiError };

const dataHora = z.iso.datetime({ offset: true });
const posicaoSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
  w: z.number().int(),
  h: z.number().int(),
});

export const widgetSchema = z
  .object({
    id: z.string(),
    dashboard_id: z.string(),
    ferramenta: z.string(),
    /** snake_case, como nos `tool_calls` do assistente. */
    argumentos: z.record(z.string(), z.unknown()),
    kind: z.enum(KINDS_WIDGET),
    titulo: z.string(),
    posicao: posicaoSchema,
    /** Tipo de gráfico salvo (#134); ausente ou null = o padrão do cartão. */
    visual: z.enum(VISUAIS_GRAFICO).nullish(),
  })
  .transform((w) => ({
    id: w.id,
    dashboardId: w.dashboard_id,
    ferramenta: w.ferramenta,
    argumentos: w.argumentos,
    kind: w.kind,
    titulo: w.titulo,
    posicao: w.posicao as PosicaoWidget,
    visual: (w.visual ?? null) as VisualGrafico | null,
  }));
export type Widget = z.output<typeof widgetSchema>;

const papeis = z
  .array(z.string())
  .transform((l) =>
    l.filter((p): p is (typeof PAPEIS_DASHBOARD)[number] =>
      (PAPEIS_DASHBOARD as readonly string[]).includes(p),
    ),
  );
const layout = z.unknown().transform((l) => {
  const lido = layoutDashboardSchema.safeParse(
    l && typeof l === 'object'
      ? { ...l, alturaLinha: (l as { altura_linha?: unknown }).altura_linha }
      : l,
  );
  return lido.success ? lido.data : LAYOUT_PADRAO;
});

const baseDashboard = {
  id: z.string(),
  nome: z.string(),
  compartilhado_com: papeis,
  layout,
  proprio: z.boolean(),
  atualizado_em: dataHora,
};

export const dashboardResumoSchema = z
  .object({ ...baseDashboard, total_widgets: z.number().int().min(0) })
  .transform((d) => ({
    id: d.id,
    nome: d.nome,
    compartilhadoCom: d.compartilhado_com,
    proprio: d.proprio,
    totalWidgets: d.total_widgets,
    atualizadoEm: d.atualizado_em,
  }));
export type DashboardResumo = z.output<typeof dashboardResumoSchema>;

export const dashboardSchema = z
  .object({ ...baseDashboard, widgets: z.array(widgetSchema) })
  .transform((d) => ({
    id: d.id,
    nome: d.nome,
    compartilhadoCom: d.compartilhado_com,
    layout: d.layout,
    proprio: d.proprio,
    atualizadoEm: d.atualizado_em,
    widgets: d.widgets,
  }));
export type Dashboard = z.output<typeof dashboardSchema>;

const fixadoSchema = z
  .object({ dashboard: z.object({ id: z.string(), nome: z.string() }), widget: widgetSchema })
  .transform((r) => ({ dashboardId: r.dashboard.id, nome: r.dashboard.nome, widget: r.widget }));
export type Fixado = z.output<typeof fixadoSchema>;

export const MSG_WIDGET_FORA = 'O resultado desta consulta veio fora do formato.';

export const dadosSchema = z
  .object({ dashboard_id: z.string(), gerado_em: dataHora, widgets: z.array(z.unknown()) })
  .transform((d) => ({
    dashboardId: d.dashboard_id,
    geradoEm: d.gerado_em,
    widgets: d.widgets.flatMap((bruto): DadosWidget[] => {
      const lido = dadosWidgetSchema.safeParse(bruto);
      if (lido.success) return [lido.data];
      const id = (bruto as { id?: unknown } | null)?.id;
      return typeof id === 'string'
        ? [{ id, ok: false, erro: { categoria: 'INTERNAL', mensagem: MSG_WIDGET_FORA } }]
        : [];
    }),
  }));
export type DadosDashboard = z.output<typeof dadosSchema>;

/** Consulta de um widget novo (snake_case nos argumentos, como o assistente chamou). */
export interface ConsultaWidget {
  ferramenta: string;
  argumentos: Record<string, unknown>;
  titulo?: string;
  /** Tipo de gráfico escolhido no cartão (#134). */
  visual?: VisualGrafico;
}

/** Filtros de quem vê, já nas chaves da API (snake_case). */
export type FiltrosApi = Partial<
  Record<'empresa_id' | 'filial_id' | 'departamento_id' | 'de' | 'ate', string>
>;

const corpoWidget = (c: ConsultaWidget) => ({
  ferramenta: c.ferramenta,
  argumentos: c.argumentos,
  ...(c.titulo ? { titulo: c.titulo } : {}),
  ...(c.visual ? { visual: c.visual } : {}),
});

export class DashboardsApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async listar(): Promise<DashboardResumo[]> {
    return z.array(dashboardResumoSchema).parse(await this.chamar('GET', '/dashboards'));
  }

  async obter(id: string): Promise<Dashboard> {
    return dashboardSchema.parse(await this.chamar('GET', `/dashboards/${encodeURIComponent(id)}`));
  }

  async dados(id: string, filtros: FiltrosApi = {}): Promise<DadosDashboard> {
    const q = new URLSearchParams(
      Object.entries(filtros).filter((p): p is [string, string] => !!p[1]),
    ).toString();
    const caminho = `/dashboards/${encodeURIComponent(id)}/dados${q ? `?${q}` : ''}`;
    return dadosSchema.parse(await this.chamar('GET', caminho));
  }

  async criar(nome: string, widgets: ConsultaWidget[] = []): Promise<Dashboard> {
    return dashboardSchema.parse(
      await this.chamar('POST', '/dashboards', { nome, widgets: widgets.map(corpoWidget) }),
    );
  }

  async atualizar(id: string, dados: { nome?: string; compartilhadoCom?: string[] }) {
    const corpo = {
      ...(dados.nome !== undefined ? { nome: dados.nome } : {}),
      ...(dados.compartilhadoCom !== undefined
        ? { compartilhado_com: dados.compartilhadoCom }
        : {}),
    };
    await this.chamar('PATCH', `/dashboards/${encodeURIComponent(id)}`, corpo);
  }

  async apagar(id: string): Promise<void> {
    await this.chamar('DELETE', `/dashboards/${encodeURIComponent(id)}`);
  }

  /** Sem `dashboardId`: o dashboard próprio mais recente (ou um "Meu painel" novo). */
  async fixar(consulta: ConsultaWidget, dashboardId?: string): Promise<Fixado> {
    return fixadoSchema.parse(
      await this.chamar('POST', '/dashboards/fixar', {
        ...corpoWidget(consulta),
        ...(dashboardId ? { dashboard_id: dashboardId } : {}),
      }),
    );
  }

  async apagarWidget(id: string, widgetId: string): Promise<void> {
    await this.chamar(
      'DELETE',
      `/dashboards/${encodeURIComponent(id)}/widgets/${encodeURIComponent(widgetId)}`,
    );
  }

  /** Troca o tipo de gráfico do widget (#134); `null` = volta ao padrão. */
  async mudarVisual(id: string, widgetId: string, visual: VisualGrafico | null): Promise<Widget> {
    return widgetSchema.parse(
      await this.chamar(
        'PATCH',
        `/dashboards/${encodeURIComponent(id)}/widgets/${encodeURIComponent(widgetId)}`,
        { visual },
      ),
    );
  }

  async salvarPosicoes(id: string, posicoes: { id: string; posicao: PosicaoWidget }[]) {
    await this.chamar('PUT', `/dashboards/${encodeURIComponent(id)}/widgets/posicoes`, {
      posicoes,
    });
  }

  private async chamar(metodo: string, caminho: string, corpo?: unknown): Promise<unknown> {
    const token = await this.obterToken();
    let res: Response;
    try {
      res = await this.http(`${this.baseUrl}${caminho}`, {
        method: metodo,
        cache: 'no-store',
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(corpo === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
    } catch {
      throw new ApiError(502, 'Não foi possível falar com a API. Ela está no ar?');
    }
    if (res.status === 204) return null;
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(res.status, mensagemDeErro(json) ?? `Falha na API (${res.status})`);
    }
    return json;
  }
}
