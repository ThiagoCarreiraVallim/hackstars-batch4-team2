'use client';
// Grade do dashboard (#107): react-grid-layout com 12 colunas no desktop (arrastar e
// redimensionar só no modo de edição, só para o dono). Abaixo de 768 px, e antes de medir a
// largura (SSR), uma coluna na ordem da grade, sem arrastar.
import 'react-grid-layout/css/styles.css';
import {
  ALTURA_LINHA_DASHBOARD,
  COLUNAS_DASHBOARD,
  type DadosWidget,
  type VisualGrafico,
} from '@frota/domain';
import { toast } from '@frota/ui';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import ReactGridLayout, { useContainerWidth, type Layout } from 'react-grid-layout';
import type { NomesRecorte } from '@/lib/assistente/destino';
import {
  mudarVisualWidgetAcao,
  removerWidgetAcao,
  salvarPosicoesAcao,
} from '@/lib/dashboards/acoes';
import type { Widget } from '@/lib/dashboards/api';
import {
  LARGURA_MINIMA_GRADE,
  MARGEM_GRADE,
  comPosicoes,
  layoutDaGrade,
  ordemNoCelular,
  posicoesAlteradas,
} from '@/lib/dashboards/grade';
import { ALCA_WIDGET, WidgetDashboard } from './widget-dashboard';

export interface GradeDashboardProps {
  dashboardId: string;
  widgets: Widget[];
  dados: readonly DadosWidget[] | null;
  permitidos: readonly string[];
  nomes: NomesRecorte;
  /** Modo de edição (só o dono): arrastar, redimensionar e remover. */
  editando?: boolean;
  /** Quem vê é o dono: trocar o tipo de gráfico grava no widget (#134). */
  proprio?: boolean;
}

export function GradeDashboard({
  dashboardId,
  widgets: iniciais,
  dados,
  permitidos,
  nomes,
  editando = false,
  proprio = false,
}: GradeDashboardProps) {
  const router = useRouter();
  // sem medir, uma coluna: o SSR e o celular não piscam a grade de 1280 px
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const [widgets, setWidgets] = useState(iniciais);
  const [removendo, setRemovendo] = useState<string | null>(null);
  const [gravandoVisual, setGravandoVisual] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  function salvar(layout: Layout) {
    const posicoes = posicoesAlteradas(widgets, layout);
    if (!posicoes.length) return;
    setWidgets((atual) => comPosicoes(atual, posicoes));
    iniciar(async () => {
      const r = await salvarPosicoesAcao({ id: dashboardId, posicoes });
      if (!r.ok) {
        toast.error(r.mensagem);
        setWidgets(iniciais);
      }
    });
  }

  function remover(w: Widget) {
    setRemovendo(w.id);
    iniciar(async () => {
      const r = await removerWidgetAcao(dashboardId, w.id);
      setRemovendo(null);
      if (!r.ok) {
        toast.error(r.mensagem);
        return;
      }
      setWidgets((atual) => atual.filter((x) => x.id !== w.id));
      toast.success(r.mensagem);
      router.refresh();
    });
  }

  /** Tipo de gráfico novo (#134): otimista; se a API recusar, volta o salvo. */
  function mudarVisual(w: Widget, visual: VisualGrafico) {
    if (!proprio || visual === w.visual) return;
    const antes = w.visual;
    const trocar = (v: VisualGrafico | null) =>
      setWidgets((atual) => atual.map((x) => (x.id === w.id ? { ...x, visual: v } : x)));
    trocar(visual);
    setGravandoVisual(w.id);
    iniciar(async () => {
      const r = await mudarVisualWidgetAcao({ id: dashboardId, widgetId: w.id, visual });
      setGravandoVisual(null);
      if (!r.ok) {
        toast.error(r.mensagem);
        trocar(antes);
      }
    });
  }

  const item = (w: Widget) => (
    <WidgetDashboard
      widget={w}
      dados={dados}
      permitidos={permitidos}
      nomes={nomes}
      editando={editando}
      removendo={removendo === w.id}
      onRemover={editando ? () => remover(w) : undefined}
      onVisual={proprio ? (v) => mudarVisual(w, v) : undefined}
      gravandoVisual={gravandoVisual === w.id}
    />
  );

  const grade = mounted && width >= LARGURA_MINIMA_GRADE;
  return (
    <div ref={containerRef} className="w-full min-w-0">
      {grade ? (
        <ReactGridLayout
          width={width}
          layout={layoutDaGrade(widgets)}
          gridConfig={{
            cols: COLUNAS_DASHBOARD,
            rowHeight: ALTURA_LINHA_DASHBOARD,
            margin: [MARGEM_GRADE, MARGEM_GRADE],
            containerPadding: [0, 0],
          }}
          dragConfig={{ enabled: editando, handle: `.${ALCA_WIDGET}`, cancel: 'button' }}
          resizeConfig={{ enabled: editando, handles: ['se'] }}
          onDragStop={(layout) => salvar(layout)}
          onResizeStop={(layout) => salvar(layout)}
        >
          {widgets.map((w) => (
            <div key={w.id} className="min-w-0">
              {item(w)}
            </div>
          ))}
        </ReactGridLayout>
      ) : (
        <ol aria-label="Widgets" className="flex flex-col gap-4">
          {ordemNoCelular(widgets).map((w) => (
            <li key={w.id} className="min-w-0">
              {item(w)}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
