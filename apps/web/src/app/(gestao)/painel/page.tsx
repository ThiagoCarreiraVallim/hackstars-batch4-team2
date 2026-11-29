import {
  AbasNav,
  AvisoSimulado,
  ChartCard,
  EstadoVazio,
  GraficoBarrasHorizontais,
  GraficoDonut,
  KpiCard,
  OrigemBadge,
  PaginaCabecalho,
  Secao,
  SecaoCabecalho,
  StatusBadge,
  buttonVariants,
  cn,
  cx,
  type LinkComponent,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NotaFrotaCard, RankingNotaFrota } from '@/components/nota-frota';
import { OrcadoRealizadoCard } from '@/components/orcado-realizado';
import {
  VISOES_PAINEL,
  faixaNota,
  filtrosAlerta,
  lerVisao,
  obterNotaFrota,
  obterOrcadoRealizado,
  obterPainel,
  obterPainelVisao,
  tomDesvio,
} from '@/lib/dados';
import { formatarMoeda, formatarPercentual, formatarPlaca } from '@/lib/formatar';
import { CONFIG_CUSTO, composicaoCusto, custoPorArea } from '@/lib/graficos-painel';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Painel da frota' };
export const dynamic = 'force-dynamic';

const NextLink = Link as LinkComponent;

type Busca = { visao?: string; item?: string; alerta?: string; orc?: string; filial?: string };

export default async function PainelPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê o painel." />;

  const busca = await searchParams;
  const visao = lerVisao(busca.visao);
  const { item, alerta, orc } = busca;
  const periodoOrc = orc === 'ano' ? 'ano' : 'mes';
  const [p, v, orcado, nota] = await Promise.all([
    obterPainel(),
    obterPainelVisao(visao),
    obterOrcadoRealizado(periodoOrc),
    visao === 'diretoria' ? obterNotaFrota() : null,
  ]);
  const hrefPainel = (mais: Partial<Busca>) =>
    `/painel?${new URLSearchParams(
      Object.entries({ ...busca, visao, ...mais }).filter((e): e is [string, string] => !!e[1]),
    )}`;
  const sel = p.naMesa.find((i) => i.id === item) ?? p.naMesa.find((i) => i.id === 'pneus')!;
  const alertas = p.alertas.filter((a) => !alerta || a.grupo === alerta);
  const filialNota = nota
    ? (nota.ranking.find((f) => f.filial === busca.filial) ?? nota.ranking[0]!)
    : null;

  return (
    <>
      <PaginaCabecalho
        titulo="Painel da frota"
        subtitulo={
          <>
            {p.totalVeiculos} veículos · {p.totalFiliais} filiais · {p.mes} · atualizado às 14:05
            (Prime API) e 06:00 (CSV Mobi7)
          </>
        }
        acoes={
          <>
            <AvisoSimulado />
            <span className="inline-flex min-h-11 items-center rounded-lg border border-border bg-white px-3 text-sm">
              Período: {p.mes}
            </span>
            <button type="button" className={buttonVariants()}>
              Enviar resumo à diretoria
            </button>
          </>
        }
      />

      <AbasNav
        rotulo="Visão do painel"
        ativo={visao}
        Link={NextLink}
        itens={VISOES_PAINEL.map((x) => ({
          id: x.id,
          rotulo: `${x.rotulo} · ${x.descricao}`,
          href: `/painel?visao=${x.id}`,
        }))}
      />

      <section aria-label="Indicadores" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {v.kpis.map((k) => (
          <KpiCard key={k.id} rotulo={k.rotulo} valor={k.valor} destaque={k.detalhe} tom={k.tom} />
        ))}
      </section>

      {/* Referência para as próximas telas: ChartCard + gráfico shadcn com dados mock. */}
      <section
        aria-label="Custos do período"
        className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]"
      >
        <ChartCard
          titulo="Custo realizado por área"
          descricao={`Combustível e locação · ${orcado.rotuloPeriodo}`}
          simulado
          visao={periodoOrc}
          visoes={[
            { valor: 'mes', rotulo: 'Mês', href: hrefPainel({ orc: '' }) },
            { valor: 'ano', rotulo: 'Ano', href: hrefPainel({ orc: 'ano' }) },
          ]}
          detalhar={{ href: '/fechamento', rotulo: 'Detalhar no fechamento' }}
          Link={NextLink}
        >
          <GraficoBarrasHorizontais
            dados={custoPorArea(orcado)}
            config={CONFIG_CUSTO}
            rotulo={`Custo realizado por área, ${orcado.rotuloPeriodo}`}
            chaveCategoria="area"
            series={['combustivel', 'locacao']}
            empilhado
            formato="moeda"
            larguraRotulo={128}
          />
        </ChartCard>
        <ChartCard
          titulo="Composição do custo"
          descricao={orcado.rotuloPeriodo}
          rodape={`Orçado: ${formatarMoeda(orcado.total.geral.previsto)} · ${formatarPercentual(orcado.total.geral.pctMeta)} da meta`}
        >
          <GraficoDonut
            dados={composicaoCusto(orcado)}
            config={CONFIG_CUSTO}
            rotulo={`Composição do custo, ${orcado.rotuloPeriodo}`}
            chaveNome="categoria"
            chaveValor="valor"
            formato="moeda"
            rotuloTotal="realizado"
          />
        </ChartCard>
      </section>

      {visao === 'operacional' && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="flex flex-col gap-6">
            <Secao>
              <SecaoCabecalho
                titulo="Exceções para agir agora"
                acao={
                  <Link href="/chamados" className={buttonVariants({ variant: 'outline' })}>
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
                        <span className="text-xs text-muted-foreground">{e.funcionalidade}</span>
                      </span>
                      <span className="text-sm font-semibold">{e.texto}</span>
                      <span className="mt-auto text-xs text-muted-foreground">
                        <OrigemBadge origem={e.origem} /> {e.origemTexto}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Secao>
          </div>
          <Secao>
            <SecaoCabecalho titulo="Saúde dos dados" descricao={`${p.mes} · F02`} />
            <p className="flex items-baseline gap-2">
              <span className="text-4xl font-bold text-ink">
                {formatarPercentual(p.semDigitacao)}
              </span>
              <span className="text-sm text-muted-foreground">
                dos registros consolidados sem digitação
              </span>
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
                      <span className="text-muted-foreground tabular-nums">{f.cobre}</span>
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
                    <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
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
                  href={hrefPainel({ alerta: id })}
                  scroll={false}
                  aria-current={(alerta ?? '') === id ? 'true' : undefined}
                  className={cx(
                    'inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-semibold',
                    (alerta ?? '') === id
                      ? 'border-primary bg-primary text-white'
                      : 'border-border text-muted-foreground',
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
                  <span className="text-xs text-muted-foreground">{a.meta}</span>
                </li>
              ))}
            </ul>
            <Link
              href="/importacao"
              className={cn(buttonVariants({ variant: 'outline' }), 'mt-4 w-full')}
            >
              Abrir integrações e importações →
            </Link>
          </Secao>
        </div>
      )}

      {visao === 'estrategica' && (
        <>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
            <div className="flex flex-col gap-6">
              <Secao>
                <SecaoCabecalho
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
                            href={hrefPainel({ item: i.id })}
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
                              <span className="text-xs text-muted-foreground">{i.sub}</span>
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
                            <span className="text-right text-sm text-muted-foreground tabular-nums">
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
                    <h3 className="text-sm font-semibold text-muted-foreground">
                      Como chegamos neste número
                    </h3>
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
                        <OrigemBadge
                          key={f.origem + f.texto}
                          origem={f.origem}
                          atualizado={f.texto}
                        />
                      ))}
                    </div>
                    <Link
                      href={sel.href}
                      className={cn(buttonVariants({ variant: 'outline' }), 'mt-auto')}
                    >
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
                  <span className="w-full text-sm text-ciano-claro">
                    + {p.horasPoupadas} poupadas no fechamento
                  </span>
                </div>
              </Secao>
            </div>
            <Secao aria-labelledby="desvios-titulo" className="flex flex-col gap-3">
              <SecaoCabecalho
                titulo={<span id="desvios-titulo">Maiores desvios de km</span>}
                descricao="Abastecido × rastreado × faturado (F06)"
              />
              <ul className="flex flex-col gap-3">
                {v.desvios.map((d) => (
                  <li key={d.placa}>
                    <Link
                      href={d.href}
                      className="flex min-h-11 flex-col gap-1 rounded-lg border border-border p-3 hover:border-primary"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <strong className="text-ink">
                          {formatarPlaca(d.placa)} · {d.filial}
                        </strong>
                        <StatusBadge tom={tomDesvio(d.desvioPct)}>
                          {Math.round(d.desvioPct)}%
                        </StatusBadge>
                      </span>
                      <span className="text-xs font-semibold text-muted-foreground">{d.tipo}</span>
                      <span className="text-sm">{d.texto}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link
                href="/conciliacao"
                className={cn(buttonVariants({ variant: 'outline' }), 'mt-auto w-full')}
              >
                Abrir conciliação de km
              </Link>
            </Secao>
          </div>
          <OrcadoRealizadoCard
            dados={orcado}
            hrefMes={hrefPainel({ orc: '' })}
            hrefAno={hrefPainel({ orc: 'ano' })}
          />
        </>
      )}

      {visao === 'diretoria' && nota && filialNota && (
        <>
          <Secao aria-labelledby="empresas-titulo" className="px-5">
            <h2 id="empresas-titulo" className="mb-3 text-lg font-bold text-ink">
              Por empresa do grupo
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    {['Empresa', 'Filiais', 'Veículos', 'Custo no mês', 'Nota da Frota'].map(
                      (t, i) => (
                        <th
                          key={t}
                          className={cx(
                            'border-b border-border px-2 py-2.5 font-semibold',
                            i > 0 && 'text-right',
                          )}
                        >
                          {t}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {v.empresas.map((e) => (
                    <tr key={e.empresa} className="border-b border-border/60 last:border-b-0">
                      <td className="px-2 py-2.5 font-semibold text-ink">{e.empresa}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{e.filiais}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{e.veiculos}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">
                        {formatarMoeda(e.custoMes)}
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <span className="inline-flex items-center gap-2">
                          <strong className="tabular-nums">{e.notaFrota}</strong>
                          <StatusBadge tom={faixaNota(e.notaFrota).tom}>
                            {faixaNota(e.notaFrota).rotulo}
                          </StatusBadge>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Secao>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <NotaFrotaCard nota={nota} filial={filialNota} />
            <RankingNotaFrota
              nota={nota}
              selecionada={filialNota.filial}
              href={(filial) => hrefPainel({ filial })}
              Link={NextLink}
            />
          </div>
        </>
      )}
    </>
  );
}
