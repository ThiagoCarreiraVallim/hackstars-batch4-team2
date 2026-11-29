// Detalhe de um indicador (`detPage`): todas as visões abertas e a tabela pivô top 25.
import { EstadoVazio, type LinkComponent } from '@frota/ui';
import { formatarMoeda } from '@/lib/formatar';
import type { LinhaBloqueio, LinhaGasto } from '@/lib/indicadores/api';
import { pivotar } from '@/lib/painel/agregar';
import { buscaDosFiltros, hrefCom, ROTULO_LOCAL, type FiltrosPainel } from '@/lib/painel/filtros';
import { formatarInteiro } from '@/lib/painel/formato';
import { cadeia, filiaisNoRecorte, kpisBloqueiosDetalhe } from '@/lib/painel/kpis';
import { rotuloMes } from '@/lib/painel/periodo';
import {
  CONFIG_CATEGORIAS,
  ROTULO_INDICADOR,
  hrefDetalhe,
  itemLocal,
  linhasDe,
  visoesDoWidget,
  type ContextoPainel,
  type Indicador,
  type WidgetId,
} from '@/lib/painel/visoes';
import { CadeiaGastos, LinhaKpis } from './indicadores-kpi';
import { TabelaPivo } from './tabela-pivo';
import { CardVisao } from './widget-painel';

const ROTULO_COMBUSTIVEL: Record<string, string> = {
  gasolina: 'Gasolina',
  etanol: 'Etanol',
  diesel: 'Diesel',
  flex: 'Flex',
};
const ROTULO_FROTA: Record<string, string> = { propria: 'Própria', locada: 'Locada' };

/** Coluna do pivô quando o período é de 1 mês (como no protótipo). */
function segundaDimensao(indicador: Indicador) {
  return (l: LinhaGasto): { chave: string; rotulo: string } | null => {
    switch (indicador) {
      case 'total':
        return l.categoria
          ? { chave: l.categoria, rotulo: CONFIG_CATEGORIAS[l.categoria].label }
          : null;
      case 'combustivel':
        return l.combustivel
          ? { chave: l.combustivel, rotulo: ROTULO_COMBUSTIVEL[l.combustivel] ?? l.combustivel }
          : null;
      case 'manutencao':
        return l.frota ? { chave: l.frota, rotulo: ROTULO_FROTA[l.frota]! } : null;
      case 'locacao':
        return { chave: 'locacao', rotulo: 'Locação' };
    }
  };
}

function Voltar({ ctx, Link }: { ctx: ContextoPainel; Link: LinkComponent }) {
  return (
    <Link
      href={hrefCom('/painel', buscaDosFiltros(ctx.busca), {})}
      className="inline-flex min-h-11 w-fit items-center text-sm font-medium text-primary hover:underline"
    >
      ← Voltar ao painel
    </Link>
  );
}

function GradeVisoes({
  widget,
  ctx,
  Link,
}: {
  widget: WidgetId;
  ctx: ContextoPainel;
  Link: LinkComponent;
}) {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      {visoesDoWidget(widget, ctx).map((v) => (
        <CardVisao
          key={v.valor}
          titulo={`${ROTULO_INDICADOR[widget]}: ${v.rotulo}`}
          visao={v}
          ctx={ctx}
          widget={widget}
          Link={Link}
        />
      ))}
    </div>
  );
}

const CHAVE_DRILL = { empresa: 'empresa', cidade: 'cidade', filial: 'filial_id' } as const;

export function DetalheGastos({
  ctx,
  indicador,
  Link,
}: {
  ctx: ContextoPainel;
  indicador: Indicador;
  Link: LinkComponent;
}) {
  const linhas = linhasDe(ctx.dados, indicador);
  const { meses } = ctx.dados.periodo;
  const porMes = meses.length > 1;
  const pivo = pivotar(
    linhas,
    itemLocal(ctx.dados, ctx.local),
    porMes
      ? (l) => (l.mes ? { chave: l.mes, rotulo: rotuloMes(l.mes) } : null)
      : segundaDimensao(indicador),
    (l) => l.valor,
    { ordemColunas: porMes ? meses : undefined },
  );
  return (
    <>
      <Voltar ctx={ctx} Link={Link} />
      <CadeiaGastos
        elos={cadeia(ctx.dados)}
        destaque={indicador}
        href={(i) => hrefDetalhe(i, ctx.busca)}
        Link={Link}
      />
      {linhas.length === 0 ? (
        <EstadoVazio
          titulo="Sem gastos no período escolhido."
          descricao="Escolha outro período ou tire algum filtro."
        />
      ) : (
        <>
          <GradeVisoes widget={indicador} ctx={ctx} Link={Link} />
          <TabelaPivo
            titulo={`${ROTULO_INDICADOR[indicador]} por ${ROTULO_LOCAL[ctx.local]}`}
            descricao={`As 25 maiores · ${ctx.dados.periodo.rotulo}`}
            pivo={pivo}
            formatar={formatarMoeda}
            hrefLinha={(chave) =>
              chave ? hrefDetalhe(indicador, ctx.busca, { [CHAVE_DRILL[ctx.local]]: chave }) : null
            }
            hrefColuna={
              porMes ? (m) => hrefDetalhe(indicador, ctx.busca, { de: m, ate: m }) : undefined
            }
            Link={Link}
          />
        </>
      )}
    </>
  );
}

export function DetalheBloqueios({
  ctx,
  filtros,
  Link,
}: {
  ctx: ContextoPainel;
  filtros: FiltrosPainel;
  Link: LinkComponent;
}) {
  const linhas = ctx.dados.bloqueios.linhas;
  const { meses } = ctx.dados.periodo;
  const porMes = meses.length > 1;
  const pivo = pivotar<LinhaBloqueio>(
    linhas,
    itemLocal(ctx.dados, ctx.local),
    porMes
      ? (l) => (l.mes ? { chave: l.mes, rotulo: rotuloMes(l.mes) } : null)
      : (l) => (l.regra ? { chave: l.regra, rotulo: l.regraRotulo ?? l.regra } : null),
    (l) => l.quantidade,
    { ordemColunas: porMes ? meses : undefined },
  );
  return (
    <>
      <Voltar ctx={ctx} Link={Link} />
      <LinhaKpis
        kpis={kpisBloqueiosDetalhe(ctx.dados, filiaisNoRecorte(ctx.dados, filtros))}
        rotulo="Bloqueios do período"
      />
      {linhas.length === 0 ? (
        <EstadoVazio
          titulo="Nenhum bloqueio no período."
          descricao="Escolha outro período ou tire algum filtro."
        />
      ) : (
        <>
          <GradeVisoes widget="bloqueios" ctx={ctx} Link={Link} />
          <TabelaPivo
            titulo={`Bloqueios por ${ROTULO_LOCAL[ctx.local]}`}
            descricao={`As 25 maiores · ${ctx.dados.periodo.rotulo}`}
            pivo={pivo}
            formatar={formatarInteiro}
            hrefLinha={(chave) =>
              chave
                ? hrefDetalhe('bloqueios', ctx.busca, { [CHAVE_DRILL[ctx.local]]: chave })
                : null
            }
            hrefColuna={
              porMes ? (m) => hrefDetalhe('bloqueios', ctx.busca, { de: m, ate: m }) : undefined
            }
            Link={Link}
          />
        </>
      )}
    </>
  );
}
