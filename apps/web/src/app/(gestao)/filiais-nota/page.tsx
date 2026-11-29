import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChartCard,
  EstadoVazio,
  GraficoBarras,
  GraficoLinha,
  PaginaCabecalho,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  type LinkComponent,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { BadgeNota, RankingNota } from '@/components/diretoria/ranking-nota';
import { EstadoErro } from '@/components/metas/estado-erro';
import { FiltroBarUrl } from '@/components/metas/filtro-bar-url';
import { notaTexto } from '@/lib/diretoria/apresentacao';
import { obterIndicadoresApi } from '@/lib/metas/cliente';
import { hrefCom, type Busca } from '@/lib/metas/filtros';
import { carregarTelaNota, selectsDoFiltro } from '@/lib/metas/tela';
import { temPapel } from '@/lib/navegacao';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Filiais e Nota da Frota' };
export const dynamic = 'force-dynamic';

const NextLink = Link as LinkComponent;
const CONFIG_NOTA = { nota: { label: 'Nota da Frota', color: 'var(--chart-3)' } };

export default async function FiliaisNotaPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const { sessao, permitido } = await exigirEscopo('painel:ler');
  if (!permitido || !temPapel(sessao, ['gestao_frota', 'diretoria']))
    return (
      <EstadoVazio
        titulo="Sem permissão"
        descricao="Só a gestão de frota e a diretoria veem o ranking das filiais."
      />
    );
  const busca = await searchParams;
  const visao = busca.visao === 'mes' ? 'mes' : 'empresa';
  const tela = await carregarTelaNota(obterIndicadoresApi('pagina'), busca, new Date(), visao);
  const href = (m: Record<string, string | undefined>) => hrefCom('/filiais-nota', busca, m);
  if (!tela.ok)
    return (
      <>
        <PaginaCabecalho titulo="Filiais e Nota da Frota" />
        <EstadoErro href={href({})} detalhe={tela.erro} />
      </>
    );

  const { ranking, grafico, filtros } = tela;
  const selecionada =
    ranking.itens.find((i) => i.chave === filtros.filial) ?? ranking.itens[0] ?? null;
  const dadosGrafico = grafico.itens.map((i) => ({ rotulo: i.rotulo, nota: i.nota }));

  return (
    <>
      <PaginaCabecalho
        titulo="Filiais e Nota da Frota"
        subtitulo={`${tela.rotuloPeriodo} · checklists, chamados e cadastro de pessoas`}
      />
      <FiltroBarUrl periodo={filtros.periodo} filtros={selectsDoFiltro(tela.opcoes, filtros)} />
      {ranking.itens.length === 0 ? (
        <EstadoVazio titulo="Sem dados no período." descricao="Troque o período ou os filtros." />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Card className="gap-3">
            <CardHeader>
              <CardTitle className="text-base text-ink">
                <h2>Ranking das filiais · Nota da Frota</h2>
              </CardTitle>
              <CardDescription>
                Clique numa filial para ver como a nota é calculada.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RankingNota
                itens={ranking.itens}
                selecionada={selecionada?.chave}
                href={(filial) => href({ filial_id: filial })}
              />
            </CardContent>
          </Card>
          <div className="flex flex-col gap-6">
            <ChartCard
              titulo="Nota da Frota"
              descricao={visao === 'mes' ? 'Meta: nota 85.' : 'Média das filiais de cada empresa.'}
              visao={visao}
              visoes={[
                { valor: 'empresa', rotulo: 'Por empresa', href: href({ visao: 'empresa' }) },
                { valor: 'mes', rotulo: 'Mês a mês', href: href({ visao: 'mes' }) },
              ]}
              Link={NextLink}
            >
              {visao === 'mes' ? (
                <GraficoLinha
                  dados={dadosGrafico}
                  config={CONFIG_NOTA}
                  rotulo="Nota da Frota mês a mês"
                  chaveX="rotulo"
                  series={['nota']}
                  meta={85}
                  rotuloMeta="Meta"
                />
              ) : (
                <GraficoBarras
                  dados={dadosGrafico}
                  config={CONFIG_NOTA}
                  rotulo="Nota da Frota por empresa"
                  chaveX="rotulo"
                  series={['nota']}
                  empilhado={false}
                />
              )}
            </ChartCard>
            {selecionada && (
              <Card className="gap-3">
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base text-ink">
                    <h2>Como a nota é calculada · {selecionada.rotulo}</h2>
                    <BadgeNota nota={selecionada.nota} />
                  </CardTitle>
                  <CardDescription>{selecionada.motivo}</CardDescription>
                </CardHeader>
                <CardContent className="px-2 sm:px-6">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Componente</TableHead>
                        <TableHead>Resultado</TableHead>
                        <TableHead className="text-right">Pontos</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selecionada.componentes.map((c) => (
                        <TableRow key={c.codigo}>
                          <TableCell className="font-medium whitespace-normal">
                            {c.rotulo} ({c.peso}%)
                          </TableCell>
                          <TableCell className="whitespace-normal text-muted-foreground tabular-nums">
                            {c.valor === null ? 'sem dado' : `${Math.round(c.valor * 100)}%`} ·{' '}
                            {c.detalhe}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {notaTexto(c.pontos)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                    <TableFooter>
                      <TableRow>
                        <TableCell colSpan={2}>Nota</TableCell>
                        <TableCell className="text-right font-bold tabular-nums">
                          {notaTexto(selecionada.nota)}
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  </Table>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Cadastros completos contam só as pessoas ativas da própria filial (celular e,
                    para condutor, validade da CNH). O histórico mês a mês usa o cadastro atual.
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </>
  );
}
