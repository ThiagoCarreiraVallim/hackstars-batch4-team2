import {
  AvisoSimulado,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChartCard,
  EstadoVazio,
  GraficoArea,
  GraficoBarras,
  KpiCard,
  PaginaCabecalho,
  buttonVariants,
  cn,
  type LinkComponent,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ListaFiliais } from '@/components/diretoria/lista-filiais';
import { BadgeNota } from '@/components/diretoria/ranking-nota';
import { EstadoErro } from '@/components/metas/estado-erro';
import { FiltroBarUrl } from '@/components/metas/filtro-bar-url';
import { GraficoSerieTempo } from '@/components/metas/grafico-serie-tempo';
import {
  acima,
  deltaGasto,
  emRelacaoAMeta,
  notaTexto,
  reaisCompacto,
} from '@/lib/diretoria/apresentacao';
import { MSG_SEM_PERFIL, carregarResumo } from '@/lib/diretoria/tela';
import { obterIndicadoresApi } from '@/lib/metas/cliente';
import { hrefCom, rotuloMes, type Busca } from '@/lib/metas/filtros';
import { selectsDoFiltro } from '@/lib/metas/tela';
import { temPapel } from '@/lib/navegacao';
import { exigirEscopo } from '@/lib/permissao';
import { formatarMoeda } from '@/lib/formatar';

export const metadata: Metadata = { title: 'Resumo da diretoria' };
export const dynamic = 'force-dynamic';

const NextLink = Link as LinkComponent;
const SERIES_GASTO = [
  { chave: 'combustivel', rotulo: 'Combustível', cor: 'var(--chart-1)' },
  { chave: 'manutencao', rotulo: 'Manutenção', cor: 'var(--chart-2)' },
  { chave: 'locacao', rotulo: 'Locação', cor: 'var(--chart-3)' },
];
const CONFIG_GASTO = Object.fromEntries(
  SERIES_GASTO.map((s) => [s.chave, { label: s.rotulo, color: s.cor }]),
);
const VISOES = [
  { valor: 'tipo', rotulo: 'Por tipo de gasto' },
  { valor: 'total', rotulo: 'Total' },
  { valor: 'comparacao', rotulo: 'Comparação' },
];

export default async function DiretoriaPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const { sessao, permitido } = await exigirEscopo('painel:ler');
  if (!permitido || !temPapel(sessao, ['diretoria', 'gestao_frota']))
    return <EstadoVazio titulo="Sem permissão" descricao={MSG_SEM_PERFIL} />;
  const busca = await searchParams;
  const tela = await carregarResumo(obterIndicadoresApi('pagina'), busca, new Date());
  const href = (m: Record<string, string | undefined>) => hrefCom('/diretoria', busca, m);
  if (!tela.ok)
    return (
      <>
        <PaginaCabecalho titulo="Resumo da diretoria" />
        <EstadoErro href={href({})} detalhe={tela.erro} />
      </>
    );

  const { resumo: r, filtros } = tela;
  const visao = VISOES.some((v) => v.valor === busca.visao) ? String(busca.visao) : 'tipo';
  const meta = emRelacaoAMeta(r.excessoMetaReais);
  const mensal = r.gastoMensal.map((g) => ({
    ...g,
    mes: rotuloMes(g.mes),
    total: Math.round((g.combustivel + g.manutencao + g.locacao) * 100) / 100,
  }));
  const simulado = r.simulado || r.origem.manutencao === 'simulado';
  const vazio = r.filiais === 0 && r.gastoTotal === 0;

  return (
    <>
      <PaginaCabecalho
        titulo="Resumo da diretoria"
        subtitulo={`${tela.rotuloPeriodo} · todas as empresas do grupo no seu escopo`}
        acoes={simulado ? <AvisoSimulado /> : undefined}
      />
      <FiltroBarUrl
        periodo={filtros.periodo}
        filtros={selectsDoFiltro(tela.opcoes, filtros, { comDepartamento: false })}
      />
      {filtros.mes && (
        <p className="text-sm text-muted-foreground">
          Detalhando {rotuloMes(filtros.mes)}.{' '}
          <Link
            href={href({ mes: undefined })}
            className="font-medium text-primary hover:underline"
          >
            Ver o período todo
          </Link>
        </p>
      )}
      {vazio ? (
        <EstadoVazio titulo="Sem dados no período." descricao="Troque o período ou os filtros." />
      ) : (
        <>
          <section aria-label="Indicadores" className="grid gap-4 sm:grid-cols-3">
            <KpiCard
              rotulo="Gasto da frota"
              valor={reaisCompacto(r.gastoTotal)}
              delta={deltaGasto(r.variacaoPct)}
              rodape={`período anterior: ${reaisCompacto(r.gastoPeriodoAnterior)}`}
            />
            <KpiCard
              rotulo="Em relação à meta"
              valor={reaisCompacto(r.excessoMetaReais)}
              tom={meta.tom}
              destaque={meta.texto}
              rodape="combustível e manutenção somados"
            />
            <KpiCard
              rotulo="Nota média das filiais"
              valor={notaTexto(r.notaMedia)}
              rodape={`meta: 85 · ${r.filiais} ${r.filiais === 1 ? 'filial' : 'filiais'}`}
            />
          </section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <ChartCard
              titulo="Gasto da frota, mês a mês"
              descricao="Combustível (Prime), manutenção e locação (planilha do cliente)."
              visao={visao}
              visoes={VISOES.map((v) => ({ ...v, href: href({ visao: v.valor }) }))}
              Link={NextLink}
              rodape={
                mensal.length > 1 ? (
                  <nav aria-label="Detalhar mês" className="flex flex-wrap items-center gap-2">
                    <span>Detalhar mês:</span>
                    {r.gastoMensal.map((g) => (
                      <Link
                        key={g.mes}
                        href={href({ mes: g.mes })}
                        className={cn(
                          buttonVariants({ variant: 'outline', size: 'sm' }),
                          'h-11 sm:h-8',
                        )}
                      >
                        {rotuloMes(g.mes)}
                      </Link>
                    ))}
                  </nav>
                ) : undefined
              }
            >
              {visao === 'total' ? (
                <GraficoArea
                  dados={mensal}
                  config={{ total: { label: 'Total', color: 'var(--chart-3)' } }}
                  rotulo="Gasto total da frota por mês"
                  formato="moeda"
                  chaveX="mes"
                  series={['total']}
                />
              ) : visao === 'comparacao' ? (
                <GraficoBarras
                  dados={mensal}
                  config={CONFIG_GASTO}
                  rotulo="Gasto da frota por mês, por tipo, lado a lado"
                  formato="moeda"
                  chaveX="mes"
                  series={SERIES_GASTO.map((s) => s.chave)}
                  empilhado={false}
                />
              ) : (
                <GraficoSerieTempo
                  id="diretoria-gasto-mensal"
                  usuario={sessao?.nome ?? 'anonimo'}
                  rotulo="Gasto da frota por tipo, mês a mês"
                  dados={mensal}
                  series={SERIES_GASTO}
                  padrao="separados"
                  formato="moeda"
                />
              )}
            </ChartCard>

            <Card className="gap-3">
              <CardHeader>
                <CardTitle className="text-base text-ink">
                  <h2>Por empresa</h2>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-1">
                  {r.porEmpresa.map((e) => {
                    const m = emRelacaoAMeta(e.excessoMetaReais);
                    return (
                      <li key={e.empresaId ?? e.empresa}>
                        <Link
                          href={href({ empresa: e.empresaId ?? undefined, filial: undefined })}
                          className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-1 hover:bg-muted"
                        >
                          <span className="flex min-w-0 flex-col">
                            <span className="font-medium text-ink">{e.empresa}</span>
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {e.filiais} {e.filiais === 1 ? 'filial' : 'filiais'} · {m.texto} ·{' '}
                              {formatarMoeda(e.gasto)}
                            </span>
                          </span>
                          <BadgeNota nota={e.notaMedia} />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <ListaFiliais
              titulo="As 3 melhores filiais"
              itens={r.melhores}
              href={(filial) => href({ filial })}
            />
            <ListaFiliais
              titulo="As 3 piores filiais"
              itens={r.piores}
              href={(filial) => href({ filial })}
              vazio="Poucas filiais no recorte para separar as piores."
            />
            <Card className="gap-3">
              <CardHeader>
                <CardTitle className="text-base text-ink">
                  <h2>Onde economizar primeiro</h2>
                </CardTitle>
                <CardDescription>Filiais acima da meta, maior excesso primeiro.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {r.ondeEconomizar.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Todas as filiais estão dentro da meta no período.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {r.ondeEconomizar.map((o) => (
                      <li key={o.filialId} className="flex flex-col text-sm">
                        <span className="flex justify-between gap-2">
                          <span className="font-medium text-ink">{o.filial}</span>
                          <strong className="text-critico tabular-nums">
                            {acima(o.excessoMetaReais)}
                          </strong>
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          combustível em {o.combustivelPct ?? '—'}% da meta · manutenção em{' '}
                          {o.manutencaoPct ?? '—'}% da meta
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <Link
                  href={hrefCom('/diretoria/ranking', busca, {})}
                  className={buttonVariants({ variant: 'outline' })}
                >
                  Ver ranking completo
                </Link>
                <Link href="/gastos" className={buttonVariants({ variant: 'ghost' })}>
                  Ver gastos em detalhe
                </Link>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </>
  );
}
