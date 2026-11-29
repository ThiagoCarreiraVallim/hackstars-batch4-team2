// Peças puras da grade dos dashboards (#107): o layout do react-grid-layout a partir dos
// widgets, o que mudou depois de arrastar e o artefato de cada widget no formato do assistente
// (o mesmo componente desenha o cartão nos dois lugares).
import {
  COLUNAS_DASHBOARD,
  MAX_ALTURA_WIDGET,
  aplicarVisualAoArtefato,
  ordemNoCelular,
  type DadosWidget,
  type EventoArtifact,
  type PosicaoWidget,
} from '@frota/domain';
import type { ChamadaFerramenta } from '../assistente/estado';
import type { Widget } from './api';

/** Abaixo disto a grade vira uma coluna (celular), sem arrastar. */
export const LARGURA_MINIMA_GRADE = 768;
export const MARGEM_GRADE = 16;

export interface ItemGrade {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW: number;
  minH: number;
  maxH: number;
}

export function layoutDaGrade(widgets: readonly Widget[]): ItemGrade[] {
  return widgets.map((w) => ({
    i: w.id,
    ...w.posicao,
    minW: 2,
    minH: 2,
    maxH: MAX_ALTURA_WIDGET,
  }));
}

/** Só os widgets que saíram do lugar (para o PUT /widgets/posicoes). */
export function posicoesAlteradas(
  widgets: readonly Widget[],
  layout: readonly Pick<ItemGrade, 'i' | 'x' | 'y' | 'w' | 'h'>[],
): { id: string; posicao: PosicaoWidget }[] {
  const porId = new Map(widgets.map((w) => [w.id, w.posicao]));
  return layout.flatMap((l) => {
    const antes = porId.get(l.i);
    if (!antes) return [];
    const w = Math.min(Math.max(1, l.w), COLUNAS_DASHBOARD);
    const posicao = {
      x: Math.min(Math.max(0, l.x), COLUNAS_DASHBOARD - w),
      y: Math.max(0, l.y),
      w,
      h: l.h,
    };
    const igual =
      antes.x === posicao.x &&
      antes.y === posicao.y &&
      antes.w === posicao.w &&
      antes.h === posicao.h;
    return igual ? [] : [{ id: l.i, posicao }];
  });
}

/** Aplica as posições novas à lista (otimista, antes da API responder). */
export function comPosicoes(
  widgets: readonly Widget[],
  posicoes: readonly { id: string; posicao: PosicaoWidget }[],
): Widget[] {
  const novas = new Map(posicoes.map((p) => [p.id, p.posicao]));
  return widgets.map((w) => (novas.has(w.id) ? { ...w, posicao: novas.get(w.id)! } : w));
}

export { ordemNoCelular };

/** A "chamada" do widget, para o recorte e o "Abrir no painel" do cartão. */
export function chamadaDoWidget(w: Widget): ChamadaFerramenta {
  return { id: w.id, nome: w.ferramenta, args: w.argumentos };
}

export type EstadoWidget =
  | { tipo: 'ok'; artefato: EventoArtifact }
  | { tipo: 'erro'; mensagem: string }
  | { tipo: 'sem-dados' };

const MSG_ERRO: Record<string, string> = {
  UNAUTHORIZED: 'Seu perfil não vê esta consulta.',
  NOT_FOUND: 'Não há dado desta consulta na sua área.',
  RATE_LIMITED: 'Muitas consultas seguidas. Atualize daqui a pouco.',
};

/** O que o widget mostra: o artefato de agora (com o título e o tipo de gráfico do widget) ou o erro. */
export function estadoDoWidget(w: Widget, dados: readonly DadosWidget[] | null): EstadoWidget {
  const d = dados?.find((x) => x.id === w.id);
  if (!d) return { tipo: 'sem-dados' };
  if (!d.ok) return { tipo: 'erro', mensagem: MSG_ERRO[d.erro.categoria] ?? d.erro.mensagem };
  return {
    tipo: 'ok',
    artefato: aplicarVisualAoArtefato(
      { ...d.artefato, title: w.titulo, toolCallId: w.id },
      w.visual,
    ),
  };
}
