// Orçado × realizado por área (centro de custo), da tabela `orcamentos` pela API
// (GET /orcamentos/resumo). Server Component; o período vem da barra de filtros.
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EstadoVazio,
  OrigemBadge,
  StatusBadge,
  cx,
} from '@frota/ui';
import { formatarMoeda, formatarPercentual } from '@/lib/formatar';
import {
  CATEGORIAS,
  ROTULO_CATEGORIA,
  type OrcadoRealizado,
  type ValorOrcado,
} from '@/lib/relatorios/tela';

const pct = (v: ValorOrcado) => (v.pctMeta === null ? '—' : formatarPercentual(v.pctMeta));

function Celulas({ v }: { v: ValorOrcado }) {
  return (
    <>
      <td className="px-2 py-2 text-right tabular-nums">{formatarMoeda(v.previsto)}</td>
      <td className="px-2 py-2 text-right tabular-nums">{formatarMoeda(v.realizado)}</td>
      <td
        className={cx(
          'px-2 py-2 text-right font-semibold tabular-nums',
          v.desvio > 0 ? 'text-critico' : 'text-sucesso',
        )}
      >
        {v.desvio > 0 ? '+' : ''}
        {formatarMoeda(v.desvio)}
      </td>
      <td className="px-2 py-2 text-right">
        <StatusBadge tom={v.tom}>{pct(v)}</StatusBadge>
      </td>
    </>
  );
}

export function OrcadoRealizadoCard({ dados }: { dados: OrcadoRealizado }) {
  const { total } = dados;
  if (dados.linhas.length === 0)
    return (
      <EstadoVazio
        titulo="Sem orçamento no período."
        descricao="Importe a planilha de custo operacional em Importação ou troque o período."
      />
    );
  const dentro = total.geral.desvio <= 0;
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="text-base text-ink">
          <h2>Orçado × realizado · {dados.rotuloPeriodo}</h2>
        </CardTitle>
        <CardDescription>
          Combustível, locação e manutenção por área. Desvio positivo = gastou acima do orçado nos
          meses já apurados.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-2 sm:px-6">
        <p className={cx('mb-3 text-sm font-bold', dentro ? 'text-sucesso' : 'text-critico')}>
          {dentro ? 'Dentro da meta' : 'Acima da meta'}: {pct(total.geral)} do orçado apurado (
          {formatarMoeda(total.geral.realizado)} de {formatarMoeda(total.geral.previsto)} no
          período)
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px] text-sm">
            <caption className="sr-only">Orçado × realizado por área</caption>
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th scope="col" rowSpan={2} className="px-2 py-1 text-left">
                  Área
                </th>
                {CATEGORIAS.map((c) => (
                  <th
                    key={c}
                    scope="colgroup"
                    colSpan={4}
                    className="border-b border-border px-2 py-1"
                  >
                    {ROTULO_CATEGORIA[c]}
                  </th>
                ))}
              </tr>
              <tr className="text-xs text-muted-foreground">
                {CATEGORIAS.flatMap((c) =>
                  ['Orçado', 'Realizado', 'Desvio', '% meta'].map((r) => (
                    <th
                      key={`${c}-${r}`}
                      scope="col"
                      className="px-2 py-1 text-right font-semibold"
                    >
                      {r}
                    </th>
                  )),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {dados.linhas.map((l) => (
                <tr key={l.area}>
                  <th scope="row" className="px-2 py-2 text-left font-semibold">
                    {l.area}
                  </th>
                  {CATEGORIAS.map((c) => (
                    <Celulas key={c} v={l[c]} />
                  ))}
                </tr>
              ))}
              <tr className="bg-background font-bold">
                <th scope="row" className="px-2 py-2 text-left">
                  Total
                </th>
                {CATEGORIAS.map((c) => (
                  <Celulas key={c} v={total[c]} />
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          Orçado: <OrigemBadge origem="manual" atualizado="planilha de custo operacional" />
          Realizado: <OrigemBadge origem="prime" atualizado="cartão" />
          <OrigemBadge origem="fatura" atualizado="locadoras e financeiro local" />
        </p>
      </CardContent>
    </Card>
  );
}
