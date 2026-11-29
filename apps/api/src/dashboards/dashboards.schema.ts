// DTOs dos dashboards (#107). As regras (posição, tamanho, papéis) vêm de @frota/domain ›
// dashboards.ts; aqui só o corpo de cada rota (camelCase depois do ZodPipe).
import {
  compartilhadoComSchema,
  filtrosDashboardSchema,
  nomeDashboardSchema,
  posicaoWidgetSchema,
  widgetAtualizacaoSchema,
  widgetNovoSchema,
  MAX_WIDGETS_DASHBOARD,
  type KindWidget,
  type LayoutDashboard,
  type PapelDashboard,
  type PosicaoWidget,
  type VisualGrafico,
} from '@frota/domain';
import { z } from 'zod';

export { filtrosDashboardSchema, widgetNovoSchema };

export const criarDashboardSchema = z.object({
  nome: nomeDashboardSchema,
  compartilhadoCom: compartilhadoComSchema.default([]),
  /** Widgets já na criação (o `criar_dashboard` do agente manda todos de uma vez). */
  widgets: z.array(widgetNovoSchema).max(MAX_WIDGETS_DASHBOARD).default([]),
});
export type CriarDashboard = z.output<typeof criarDashboardSchema>;

export const atualizarDashboardSchema = z
  .object({
    nome: nomeDashboardSchema.optional(),
    compartilhadoCom: compartilhadoComSchema.optional(),
  })
  .refine((d) => d.nome !== undefined || d.compartilhadoCom !== undefined, {
    message: 'Informe o nome ou com quem compartilhar.',
  });
export type AtualizarDashboard = z.output<typeof atualizarDashboardSchema>;

/** Título, posição ou tipo de gráfico (`visual: null` volta ao padrão, #134). */
export const atualizarWidgetSchema = widgetAtualizacaoSchema;
export type AtualizarWidget = z.output<typeof atualizarWidgetSchema>;

/** A grade inteira depois de arrastar ou redimensionar (só os widgets que mudaram, ou todos). */
export const posicoesSchema = z.object({
  posicoes: z
    .array(z.object({ id: z.uuid(), posicao: posicaoWidgetSchema }))
    .min(1)
    .max(MAX_WIDGETS_DASHBOARD),
});
export type Posicoes = z.output<typeof posicoesSchema>;

/** "Fixar no painel": sem `dashboardId`, vai para o dashboard próprio mais recente (ou um novo). */
export const fixarSchema = widgetNovoSchema.extend({ dashboardId: z.uuid().optional() });
export type Fixar = z.output<typeof fixarSchema>;

export interface Widget {
  id: string;
  dashboardId: string;
  ferramenta: string;
  /** Como foram salvos (camelCase; saem em snake_case pelo interceptor). */
  argumentos: Record<string, unknown>;
  kind: KindWidget;
  titulo: string;
  /** Tipo de gráfico (#134); null = o padrão do cartão. Só vale para `bars`/`series`. */
  visual: VisualGrafico | null;
  posicao: PosicaoWidget;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface Dashboard {
  id: string;
  /** Dono (id em `usuarios`). */
  usuarioId: string;
  nome: string;
  compartilhadoCom: PapelDashboard[];
  layout: LayoutDashboard;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface DashboardComWidgets extends Dashboard {
  widgets: Widget[];
}

/** Widget pronto para gravar (ferramenta conferida, `kind` do catálogo, posição resolvida). */
export interface WidgetParaGravar {
  ferramenta: string;
  argumentos: Record<string, unknown>;
  kind: KindWidget;
  titulo: string;
  visual: VisualGrafico | null;
  posicao: PosicaoWidget;
}
