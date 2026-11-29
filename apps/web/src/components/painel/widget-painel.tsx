import { AvisoSimulado, ChartCard, type LinkComponent } from '@frota/ui';
import { hrefCom } from '@/lib/painel/filtros';
import {
  ROTULO_INDICADOR,
  hrefDetalhe,
  visaoEscolhida,
  visoesDoWidget,
  type ContextoPainel,
  type Visao,
  type WidgetId,
} from '@/lib/painel/visoes';
import { GraficoVisao } from './grafico-visao';

export const AVISO_CUSTOS_SIMULADOS =
  'Manutenção e locação simuladas até a planilha de custo operacional ser importada';

/** Manutenção ou locação ainda com o realizado simulado do seed? */
export function custosSimulados(ctx: ContextoPainel, widget: WidgetId): boolean {
  const o = ctx.dados.gastos.origem;
  if (widget === 'manutencao') return o.manutencao === 'simulado';
  if (widget === 'locacao') return o.locacao === 'simulado';
  if (widget === 'total') return o.manutencao === 'simulado' || o.locacao === 'simulado';
  return false;
}

const VAZIO: Record<WidgetId, string> = {
  total: 'Sem gastos no período escolhido.',
  combustivel: 'Sem gastos no período escolhido.',
  manutencao: 'Sem gastos no período escolhido.',
  locacao: 'Sem gastos no período escolhido.',
  bloqueios: 'Nenhum bloqueio no período.',
};

/** Widget do painel: ChartCard com o seletor de visões (`?v_<widget>=`) e "Detalhar". */
export function WidgetPainel({
  widget,
  ctx,
  caminho,
  ancora,
  Link,
}: {
  widget: WidgetId;
  ctx: ContextoPainel;
  /** Página atual (o seletor de visão volta para ela). */
  caminho: string;
  /** id da seção (o link da visão volta para ela). */
  ancora: string;
  Link: LinkComponent;
}) {
  const visoes = visoesDoWidget(widget, ctx);
  const ativa = visaoEscolhida(widget, visoes, ctx.busca);
  const titulo = ROTULO_INDICADOR[widget];
  return (
    <ChartCard
      titulo={titulo}
      descricao={ctx.dados.periodo.rotulo}
      visao={ativa.valor}
      visoes={visoes.map((v) => ({
        valor: v.valor,
        rotulo: v.rotulo,
        href: `${hrefCom(caminho, ctx.busca, { [`v_${widget}`]: v.valor })}#${ancora}`,
      }))}
      detalhar={{ href: hrefDetalhe(widget, ctx.busca) }}
      rodape={
        custosSimulados(ctx, widget) ? (
          <AvisoSimulado variante="faixa" texto={AVISO_CUSTOS_SIMULADOS} className="w-full" />
        ) : undefined
      }
      Link={Link}
    >
      <GraficoVisao
        visao={ativa}
        rotulo={`${titulo}: ${ativa.rotulo}`}
        Link={Link}
        vazio={VAZIO[widget]}
      />
    </ChartCard>
  );
}

/** Uma visão num card próprio (detalhe: todas abertas, sem seletor). */
export function CardVisao({
  titulo,
  visao,
  ctx,
  widget,
  Link,
}: {
  titulo: string;
  visao: Visao;
  ctx: ContextoPainel;
  widget: WidgetId;
  Link: LinkComponent;
}) {
  return (
    <ChartCard
      titulo={titulo}
      descricao={ctx.dados.periodo.rotulo}
      rodape={
        custosSimulados(ctx, widget) ? (
          <AvisoSimulado variante="faixa" texto={AVISO_CUSTOS_SIMULADOS} className="w-full" />
        ) : undefined
      }
      Link={Link}
    >
      <GraficoVisao visao={visao} rotulo={titulo} Link={Link} vazio={VAZIO[widget]} />
    </ChartCard>
  );
}
