import {
  AvisoSimulado,
  Secao,
  EstadoVazio,
  OrigemBadge,
  PaginaCabecalho,
  KpiCard,
  StatusBadge,
  cx,
  buttonVariants,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { barrasConciliacao, filtrarConciliacao, obterConciliacao, tomDesvio } from '@/lib/dados';
import { formatarKm, formatarMoeda, formatarNumero, formatarPlaca } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Conciliação de km' };
export const dynamic = 'force-dynamic';

const pct = (v: number) => `${formatarNumero(Math.round(v))}%`;

export default async function ConciliacaoPage({
  searchParams,
}: {
  searchParams: Promise<{ todos?: string; placa?: string }>;
}) {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido) return <EstadoVazio titulo="Sem permissão" />;
  const busca = await searchParams;
  const soDesvios = busca.todos !== '1';
  const c = await obterConciliacao();
  const linhas = filtrarConciliacao(c.linhas, soDesvios, c.toleranciaPct);
  const sel = linhas.find((l) => l.placa === busca.placa) ?? linhas[0] ?? null;
  const url = (q: { todos?: boolean; placa?: string }) => {
    const p = new URLSearchParams();
    if (q.todos) p.set('todos', '1');
    if (q.placa) p.set('placa', q.placa);
    return `/conciliacao${p.size ? `?${p}` : ''}`;
  };

  return (
    <>
      <PaginaCabecalho
        titulo={`Conciliação de km · ${c.periodo}`}
        subtitulo="Abastecido (Prime) × rastreado (Mobi7/SigaSul) × faturado ao cliente (OS de serviço)"
        acoes={
          <>
            <AvisoSimulado />
            <Link
              href={url({ todos: soDesvios, placa: sel?.placa })}
              aria-current={soDesvios ? 'true' : undefined}
              className={cx(
                buttonVariants({ variant: 'outline' }),
                soDesvios && 'border-ink bg-ink text-white hover:bg-ink',
              )}
            >
              Só desvios acima de {c.toleranciaPct}%
            </Link>
            <button type="button" className={buttonVariants({ variant: 'outline' })}>
              Exportar para Excel
            </button>
          </>
        }
      />

      <section aria-label="Resumo" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          rotulo="Km rastreados"
          valor={formatarNumero(c.resumo.kmRastreados)}
          destaque={`${c.resumo.veiculosComDados} veículos com dados`}
        />
        <KpiCard
          rotulo="Km faturados em OS"
          valor={formatarNumero(c.resumo.kmFaturados)}
          destaque="só depto Serviços"
        />
        <KpiCard
          rotulo="Km de serviço sem OS"
          valor={formatarNumero(c.resumo.kmSemOs)}
          destaque={`possível cobrança não feita · ~ ${formatarMoeda(c.resumo.kmSemOs * c.valorKm)}`}
          tom="atencao"
        />
        <KpiCard
          rotulo="Veículos com desvio"
          valor={String(c.resumo.veiculosComDesvio)}
          destaque={`acima de ${c.toleranciaPct}% entre fontes`}
          tom="critico"
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_480px]">
        <Secao className="overflow-x-auto px-6 py-5">
          <table className="w-full border-collapse text-sm tabular-nums">
            <caption className="sr-only">
              Conciliação por veículo{soDesvios ? `, só desvios acima de ${c.toleranciaPct}%` : ''}
            </caption>
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="border-b border-border px-2 py-2.5 font-semibold">Placa</th>
                <th className="border-b border-border px-2 py-2.5 font-semibold">Filial · depto</th>
                <th className="border-b border-border px-2 py-2.5 text-right font-semibold">
                  Abastecido
                </th>
                <th className="border-b border-border px-2 py-2.5 text-right font-semibold">
                  Rastreado
                </th>
                <th className="border-b border-border px-2 py-2.5 text-right font-semibold">
                  Faturado
                </th>
                <th className="border-b border-border px-2 py-2.5 text-right font-semibold">
                  Maior desvio %
                </th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => {
                const on = l.placa === sel?.placa;
                return (
                  <tr
                    key={l.placa}
                    className={cx('border-b border-border/60', on && 'bg-primary/5')}
                  >
                    <td className="px-2">
                      <Link
                        href={url({ todos: !soDesvios, placa: l.placa })}
                        aria-current={on ? 'true' : undefined}
                        scroll={false}
                        className="inline-flex min-h-11 items-center font-bold text-primary hover:underline"
                      >
                        {formatarPlaca(l.placa)}
                      </Link>
                    </td>
                    <td className="px-2">
                      {l.filial} · {l.departamento}
                    </td>
                    <td className="px-2 text-right">{formatarNumero(l.kmPrime)}</td>
                    <td className="px-2 text-right">{formatarNumero(l.kmRastreador)}</td>
                    <td className="px-2 text-right">
                      {l.kmOs === null ? (
                        <span className="text-muted-foreground">não se aplica</span>
                      ) : (
                        formatarNumero(l.kmOs)
                      )}
                    </td>
                    <td className="px-2 text-right">
                      <StatusBadge tom={tomDesvio(l.maiorDesvioPct, c.toleranciaPct)}>
                        {pct(l.maiorDesvioPct)}
                      </StatusBadge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {linhas.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhum veículo com desvio.
            </p>
          )}
        </Secao>

        {sel && (
          <Secao
            aria-label={`Detalhe de ${formatarPlaca(sel.placa)}`}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1">
              <h2 className="text-[22px] font-extrabold text-ink">{formatarPlaca(sel.placa)}</h2>
              <span className="text-sm text-muted-foreground">
                {sel.filial} · {sel.departamento} · maior desvio {pct(sel.maiorDesvioPct)}
              </span>
            </div>
            <ul className="flex flex-col gap-3.5">
              {barrasConciliacao(sel).map((b) => (
                <li key={b.rotulo} className="flex flex-col gap-1.5">
                  <span className="flex justify-between gap-2 text-sm">
                    <span className="text-foreground">{b.rotulo}</span>
                    <strong className="tabular-nums">
                      {b.km === null ? 'não se aplica' : formatarKm(b.km)}
                    </strong>
                  </span>
                  <span aria-hidden="true" className="h-5 rounded-r bg-background">
                    <span
                      className="block h-5 rounded-r bg-primary"
                      style={{ width: `${b.largura}%` }}
                    />
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-1.5 rounded-xl bg-atencao-suave px-4 py-3.5">
              <strong className="text-[15px] text-atencao">O que pode explicar</strong>
              <p className="text-sm leading-relaxed text-foreground">{sel.explicacao}</p>
            </div>
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              Fontes: <OrigemBadge origem="prime" atualizado="há 12 min" />
              <OrigemBadge origem="mobi7" atualizado="hoje 06:00" />
              <OrigemBadge origem="sigasul" atualizado="27/11" />
            </p>
            <div className="mt-auto flex flex-wrap gap-2.5">
              <button type="button" className={buttonVariants()}>
                Abrir chamado de verificação
              </button>
              <Link
                href={`/veiculos/${sel.placa}`}
                className={buttonVariants({ variant: 'outline' })}
              >
                Ver ficha
              </Link>
            </div>
          </Secao>
        )}
      </div>
    </>
  );
}
