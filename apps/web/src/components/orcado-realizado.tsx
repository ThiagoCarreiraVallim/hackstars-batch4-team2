// Bloco "Orçado × realizado" do Painel: combustível e locação por área, no mês ou no ano.
import { AvisoSimulado, Secao, SecaoCabecalho, OrigemBadge, StatusBadge, cx } from '@frota/ui';
import Link from 'next/link';
import type { OrcadoRealizado, ValorOrcado } from '@/lib/dados';
import { formatarMoeda, formatarPercentual } from '@/lib/formatar';

const pct = (v: ValorOrcado) => (Number.isFinite(v.pctMeta) ? formatarPercentual(v.pctMeta) : '—');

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

export function OrcadoRealizadoCard({
  dados,
  hrefMes,
  hrefAno,
}: {
  dados: OrcadoRealizado;
  hrefMes: string;
  hrefAno: string;
}) {
  const { total } = dados;
  return (
    <Secao>
      <SecaoCabecalho
        titulo={`Orçado × realizado · ${dados.rotuloPeriodo}`}
        descricao="Combustível e locação por área. Desvio positivo = gastou acima do orçado."
        acao={<AvisoSimulado texto="valores simulados" />}
      />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Período do orçamento" className="flex gap-1 rounded-lg bg-background p-1">
          {(
            [
              ['mes', 'Mês', hrefMes],
              ['ano', 'Ano', hrefAno],
            ] as const
          ).map(([id, rotulo, href]) => (
            <Link
              key={id}
              href={href}
              scroll={false}
              aria-current={dados.periodo === id ? 'true' : undefined}
              className={cx(
                'inline-flex min-h-11 items-center rounded-md px-4 text-sm',
                dados.periodo === id
                  ? 'bg-ink font-bold text-white'
                  : 'font-semibold text-muted-foreground',
              )}
            >
              {rotulo}
            </Link>
          ))}
        </nav>
        <p
          className={cx('text-sm font-bold', dados.dentroDaMeta ? 'text-sucesso' : 'text-critico')}
        >
          {dados.dentroDaMeta ? 'Dentro da meta' : 'Acima da meta'}: {pct(total.geral)} do orçado (
          {formatarMoeda(total.geral.realizado)} de {formatarMoeda(total.geral.previsto)})
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[880px] text-sm">
          <caption className="sr-only">Orçado × realizado por área</caption>
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th scope="col" rowSpan={2} className="px-2 py-1 text-left">
                Área
              </th>
              <th scope="colgroup" colSpan={4} className="border-b border-border px-2 py-1">
                Combustível
              </th>
              <th scope="colgroup" colSpan={4} className="border-b border-border px-2 py-1">
                Locação
              </th>
            </tr>
            <tr className="text-xs text-muted-foreground">
              {[
                'Orçado',
                'Realizado',
                'Desvio',
                '% meta',
                'Orçado',
                'Realizado',
                'Desvio',
                '% meta',
              ].map((c, i) => (
                <th key={`${c}${i}`} scope="col" className="px-2 py-1 text-right font-semibold">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {dados.linhas.map((l) => (
              <tr key={l.area}>
                <th scope="row" className="px-2 py-2 text-left font-semibold">
                  {l.area}
                </th>
                <Celulas v={l.combustivel} />
                <Celulas v={l.locacao} />
              </tr>
            ))}
            <tr className="bg-background font-bold">
              <th scope="row" className="px-2 py-2 text-left">
                Total
              </th>
              <Celulas v={total.combustivel} />
              <Celulas v={total.locacao} />
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        Orçado: <OrigemBadge origem="manual" atualizado="planilha de custo operacional" />
        Combustível: <OrigemBadge origem="prime" atualizado="cartão" />
        Locação: <OrigemBadge origem="fatura" atualizado="locadoras · fechamento" />
      </p>
    </Secao>
  );
}
