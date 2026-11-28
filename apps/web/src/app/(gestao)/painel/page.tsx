import {
  AvisoSimulado,
  Card,
  CardHeader,
  EmptyState,
  OrigemBadge,
  PageHeader,
  StatTile,
  StatusBadge,
  buttonClassName,
  cx,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { OrcadoRealizadoCard } from '@/components/orcado-realizado';
import { filtrosAlerta, obterOrcadoRealizado, obterPainel } from '@/lib/dados';
import { formatarMoeda, formatarPercentual } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Painel da frota' };
export const dynamic = 'force-dynamic';

export default async function PainelPage({
  searchParams,
}: {
  searchParams: Promise<{ item?: string; alerta?: string; orc?: string }>;
}) {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido)
    return <EmptyState titulo="Sem permissão" descricao="Seu perfil não vê o painel." />;

  const { item, alerta, orc } = await searchParams;
  const periodoOrc = orc === 'ano' ? 'ano' : 'mes';
  const [p, orcado] = await Promise.all([obterPainel(), obterOrcadoRealizado(periodoOrc)]);
  const hrefPainel = (mais: Record<string, string>) =>
    `/painel?${new URLSearchParams(Object.entries({ item: item ?? '', alerta: alerta ?? '', orc: orc ?? '', ...mais }).filter(([, v]) => v))}`;
  const sel = p.naMesa.find((i) => i.id === item) ?? p.naMesa.find((i) => i.id === 'pneus')!;
  const alertas = p.alertas.filter((a) => !alerta || a.grupo === alerta);

  return (
    <>
      <PageHeader
        titulo="Painel da frota"
        subtitulo={
          <>
            {p.totalVeiculos} veículos · {p.totalFiliais} filiais · {p.mes} · atualizado às 14:05
            (Prime API) e 06:00 (CSV Mobi7)
          </>
        }
        acoes={
          <>
            <span className="inline-flex min-h-11 items-center rounded-lg border border-border bg-white px-3 text-sm">
              Período: {p.mes}
            </span>
            <button type="button" className={buttonClassName('primary')}>
              Enviar resumo à diretoria
            </button>
          </>
        }
      />

      <section aria-label="Indicadores" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {p.kpis.map((k) => (
          <StatTile
            key={k.rotulo}
            rotulo={k.rotulo}
            valor={k.valor}
            variacao={k.variacao}
            tom={k.tom}
          />
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader
              titulo="Dinheiro e horas na mesa · novembro"
              descricao="O que o cruzamento dos dados achou para recuperar ou poupar. Clique numa linha para ver a conta."
              acao={<AvisoSimulado texto="Valores simulados · seed da demo" />}
            />
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
              <ul className="flex flex-col gap-2">
                {p.naMesa.map((i) => {
                  const on = i.id === sel.id;
                  const pct = i.valor ? Math.round((i.valor / p.totalNaMesa) * 100) : 92;
                  return (
                    <li key={i.id}>
                      <Link
                        href={`/painel?item=${i.id}`}
                        scroll={false}
                        aria-current={on ? 'true' : undefined}
                        className={cx(
                          'grid min-h-[72px] grid-cols-[minmax(0,1fr)_100px_130px] items-center gap-4 rounded-xl px-4 py-2.5',
                          on
                            ? 'border-2 border-primary bg-primary-suave'
                            : 'border border-border bg-white hover:border-primary',
                        )}
                      >
                        <span className="flex min-w-0 flex-col gap-1">
                          <span className="font-semibold text-ink">{i.rotulo}</span>
                          <span className="text-xs text-muted">{i.sub}</span>
                          <span className="h-1.5 w-full rounded-full bg-background">
                            <span
                              className={cx(
                                'block h-1.5 rounded-full',
                                i.valor ? 'bg-primary' : 'bg-sucesso',
                              )}
                              style={{ width: `${pct}%` }}
                            />
                          </span>
                        </span>
                        <span className="text-right text-sm text-muted tabular-nums">
                          {i.quantidade}
                        </span>
                        <span className="text-right font-bold text-ink tabular-nums">
                          {i.valorTexto}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <aside
                aria-label="Como chegamos neste número"
                className="flex flex-col gap-3 rounded-xl bg-background p-4"
              >
                <h3 className="text-sm font-semibold text-muted">Como chegamos neste número</h3>
                <p className="font-bold text-ink">
                  {sel.rotulo} · {sel.valorTexto}
                </p>
                <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm">
                  {sel.passos.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
                <div className="flex flex-wrap gap-1.5">
                  {sel.fontes.map((f) => (
                    <OrigemBadge key={f.origem + f.texto} origem={f.origem} atualizado={f.texto} />
                  ))}
                </div>
                <Link href={sel.href} className={buttonClassName('ghost', 'mt-auto')}>
                  {sel.cta} →
                </Link>
              </aside>
            </div>
            <div className="mt-6 flex flex-wrap items-end justify-between gap-2 rounded-xl bg-ink p-5 text-white">
              <span className="text-sm">
                Total na mesa em novembro <span className="text-white/80">(simulado)</span>
              </span>
              <span className="text-3xl font-bold tabular-nums">
                {formatarMoeda(p.totalNaMesa)}
              </span>
              <span className="w-full text-sm text-accent">
                + {p.horasPoupadas} poupadas no fechamento
              </span>
            </div>
          </Card>

          <Card>
            <CardHeader
              titulo="Exceções para agir agora"
              acao={
                <Link href="/chamados" className={buttonClassName('ghost')}>
                  Ver fila de chamados →
                </Link>
              }
            />
            <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
              {p.excecoes.map((e) => (
                <li key={e.id}>
                  <Link
                    href={e.href}
                    className="flex h-full min-h-11 flex-col gap-1.5 rounded-xl border border-border p-3 hover:border-primary"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusBadge tom={e.tom}>{e.rotulo}</StatusBadge>
                      <span className="text-xs text-muted">{e.funcionalidade}</span>
                    </span>
                    <span className="text-sm font-semibold">{e.texto}</span>
                    <span className="mt-auto text-xs text-muted">
                      <OrigemBadge origem={e.origem} /> {e.origemTexto}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <Card>
          <CardHeader titulo="Saúde dos dados" descricao={`${p.mes} · F02`} />
          <p className="flex items-baseline gap-2">
            <span className="text-4xl font-bold text-ink">
              {formatarPercentual(p.semDigitacao)}
            </span>
            <span className="text-sm text-muted">dos registros consolidados sem digitação</span>
          </p>
          <ul className="mt-4 flex flex-col gap-3">
            {p.fontes.map((f) => (
              <li key={f.nome} className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2 font-semibold">
                    <OrigemBadge origem={f.origem} />
                    {f.nome}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-muted tabular-nums">{f.cobre}</span>
                    <StatusBadge tom={f.tom}>{f.situacao}</StatusBadge>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2 flex-1 rounded-full bg-background">
                    <span
                      className="block h-2 rounded-full bg-primary"
                      style={{ width: `${f.cobertura * 100}%` }}
                    />
                  </span>
                  <span className="w-10 text-right text-xs text-muted tabular-nums">
                    {formatarPercentual(f.cobertura)}
                  </span>
                </div>
              </li>
            ))}
          </ul>

          <h3 className="mt-6 mb-2 font-bold text-ink">Alertas de dados</h3>
          <nav aria-label="Filtrar alertas" className="mb-3 flex flex-wrap gap-1.5">
            {filtrosAlerta(p.alertas).map(({ id, rotulo, total }) => (
              <Link
                key={id}
                href={id ? `/painel?item=${sel.id}&alerta=${id}` : `/painel?item=${sel.id}`}
                scroll={false}
                aria-current={(alerta ?? '') === id ? 'true' : undefined}
                className={cx(
                  'inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-semibold',
                  (alerta ?? '') === id
                    ? 'border-primary bg-primary text-white'
                    : 'border-border text-muted',
                )}
              >
                {rotulo} · {total}
              </Link>
            ))}
          </nav>
          <ul className="flex flex-col gap-3">
            {alertas.map((a) => (
              <li key={a.id} className="flex flex-col gap-1 rounded-lg border border-border p-3">
                <StatusBadge tom={a.tom}>{a.rotulo}</StatusBadge>
                <span className="text-sm">{a.texto}</span>
                <span className="text-xs text-muted">{a.meta}</span>
              </li>
            ))}
          </ul>
          <Link href="/importacao" className={buttonClassName('ghost', 'mt-4 w-full')}>
            Abrir integrações e importações →
          </Link>
        </Card>
      </div>
      <OrcadoRealizadoCard
        dados={orcado}
        hrefMes={hrefPainel({ orc: '' })}
        hrefAno={hrefPainel({ orc: 'ano' })}
      />
    </>
  );
}
