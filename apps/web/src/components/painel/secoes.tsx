// Seções do painel desta issue (registradas em lib/painel/secoes.ts).
import { ChartCard, type LinkComponent } from '@frota/ui';
import { kpisBloqueiosPainel, kpisResumo } from '@/lib/painel/kpis';
import { porSetor, porUnidade, type ContextoPainel, type WidgetId } from '@/lib/painel/visoes';
import { EmpresasCard } from './empresas-card';
import { GraficoVisao } from './grafico-visao';
import { LinhaKpis } from './indicadores-kpi';
import { WidgetPainel } from './widget-painel';

export interface PropsSecao {
  ctx: ContextoPainel;
  Link: LinkComponent;
  /** id da seção (âncora do qnav). */
  ancora: string;
}

export function SecaoKpisResumo({ ctx }: PropsSecao) {
  return <LinhaKpis kpis={kpisResumo(ctx.dados)} rotulo="Resumo do período" />;
}

export function SecaoEmpresas({ ctx }: PropsSecao) {
  return ctx.dados.empresas ? <EmpresasCard resumo={ctx.dados.empresas} /> : null;
}

export function SecaoUnidade({ ctx, Link }: PropsSecao) {
  const v = porUnidade(ctx);
  return (
    <ChartCard
      titulo="Gasto por unidade"
      descricao={`As 17 maiores · ${ctx.dados.periodo.rotulo}`}
      Link={Link}
    >
      <GraficoVisao
        visao={v}
        rotulo="Gasto por unidade"
        Link={Link}
        vazio="Sem gastos no período escolhido."
      />
    </ChartCard>
  );
}

export function SecaoSetor({ ctx, Link }: PropsSecao) {
  const v = porSetor(ctx);
  return (
    <ChartCard titulo="Gasto por setor" descricao={ctx.dados.periodo.rotulo} Link={Link}>
      <GraficoVisao
        visao={v}
        rotulo="Gasto por setor"
        Link={Link}
        vazio="Sem gastos no período escolhido."
      />
    </ChartCard>
  );
}

export function SecaoKpisBloqueios({ ctx }: PropsSecao) {
  return <LinhaKpis kpis={kpisBloqueiosPainel(ctx.dados)} rotulo="Bloqueios do período" />;
}

/** Seção de widget (Gasto total, Combustível, Manutenção, Locação ou Bloqueios). */
export function secaoWidget(widget: WidgetId) {
  function SecaoWidget({ ctx, Link, ancora }: PropsSecao) {
    return <WidgetPainel widget={widget} ctx={ctx} caminho="/painel" ancora={ancora} Link={Link} />;
  }
  SecaoWidget.displayName = `SecaoWidget(${widget})`;
  return SecaoWidget;
}
