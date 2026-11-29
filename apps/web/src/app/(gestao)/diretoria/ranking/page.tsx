import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ChartCard,
  EstadoVazio,
  GraficoBarrasHorizontais,
  PaginaCabecalho,
  TOM_TEXTO,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  cn,
  type LinkComponent,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { BadgeNota } from '@/components/diretoria/ranking-nota';
import { EstadoErro } from '@/components/metas/estado-erro';
import { FiltroBarUrl } from '@/components/metas/filtro-bar-url';
import { emRelacaoAMeta, notaTexto } from '@/lib/diretoria/apresentacao';
import { MSG_SEM_PERFIL, carregarRanking, melhoresEPiores } from '@/lib/diretoria/tela';
import { formatarMoeda } from '@/lib/formatar';
import { obterIndicadoresApi } from '@/lib/metas/cliente';
import { hrefCom, type Busca } from '@/lib/metas/filtros';
import { selectsDoFiltro } from '@/lib/metas/tela';
import { temPapel } from '@/lib/navegacao';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Melhores e piores filiais' };
export const dynamic = 'force-dynamic';

const NextLink = Link as LinkComponent;

export default async function RankingPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const { sessao, permitido } = await exigirEscopo('painel:ler');
  if (!permitido || !temPapel(sessao, ['diretoria', 'gestao_frota']))
    return <EstadoVazio titulo="Sem permissão" descricao={MSG_SEM_PERFIL} />;
  const busca = await searchParams;
  const tela = await carregarRanking(obterIndicadoresApi('pagina'), busca, new Date());
  const href = (m: Record<string, string | undefined>) => hrefCom('/diretoria/ranking', busca, m);
  if (!tela.ok)
    return (
      <>
        <PaginaCabecalho titulo="Melhores e piores filiais" />
        <EstadoErro href={href({})} detalhe={tela.erro} />
      </>
    );

  const { ranking, filtros } = tela;
  const visao = busca.visao === 'gasto' ? 'gasto' : 'nota';
  const itens = ranking.itens;
  const n = itens.length;
  const melhores = itens.slice(0, 3);
  const piores = itens.slice(Math.max(3, n - 3)).reverse();
  const nomes = (fs: typeof itens) =>
    fs.map((f) => `${f.cidade} (${notaTexto(f.nota)})`).join(', ');

  return (
    <>
      <PaginaCabecalho titulo="Melhores e piores filiais" subtitulo={tela.rotuloPeriodo} />
      <FiltroBarUrl
        periodo={filtros.periodo}
        filtros={selectsDoFiltro(tela.opcoes, filtros, { comDepartamento: false })}
      />
      {n === 0 ? (
        <EstadoVazio titulo="Sem dados no período." descricao="Troque o período ou os filtros." />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <Card className="gap-3">
            <CardHeader>
              <CardTitle className="text-base text-ink">
                <h2>Todas as filiais, da melhor para a pior</h2>
              </CardTitle>
            </CardHeader>
            <CardContent className="px-2 sm:px-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Filial</TableHead>
                    <TableHead>Empresa</TableHead>
                    <TableHead>Nota</TableHead>
                    <TableHead className="text-right">Gasto</TableHead>
                    <TableHead>Em relação à meta</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {itens.map((f) => {
                    const meta = emRelacaoAMeta(f.excessoMetaReais);
                    return (
                      <TableRow key={f.filialId}>
                        <TableCell className="tabular-nums">{f.posicao}</TableCell>
                        <TableCell className="font-medium">
                          <Link
                            href={hrefCom('/diretoria', busca, { filial: f.filialId })}
                            className="inline-flex min-h-11 items-center text-primary hover:underline"
                          >
                            {f.cidade}
                          </Link>
                        </TableCell>
                        <TableCell>{f.empresa}</TableCell>
                        <TableCell>
                          <BadgeNota nota={f.nota} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatarMoeda(f.gasto)}
                        </TableCell>
                        <TableCell className={cn('tabular-nums', TOM_TEXTO[meta.tom])}>
                          {meta.texto}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <div className="flex flex-col gap-6">
            <Card className="gap-3">
              <CardHeader>
                <CardTitle className="text-base text-ink">
                  <h2>Resumo</h2>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm">
                <p>
                  <strong>3 melhores:</strong> {nomes(melhores)}.
                </p>
                {piores.length > 0 && (
                  <p>
                    <strong>3 piores:</strong> {nomes(piores)}.
                  </p>
                )}
                {ranking.diferencaMelhorPior !== null && (
                  <p className="text-muted-foreground">
                    Diferença de nota entre a melhor e a pior:{' '}
                    {notaTexto(ranking.diferencaMelhorPior)} pontos. Levar as 3 piores até a média é
                    o caminho mais rápido para reduzir custo.
                  </p>
                )}
              </CardContent>
            </Card>
            <ChartCard
              titulo="3 melhores e 3 piores"
              visao={visao}
              visoes={[
                { valor: 'nota', rotulo: 'Nota da Frota', href: href({ visao: 'nota' }) },
                { valor: 'gasto', rotulo: 'Gasto x meta', href: href({ visao: 'gasto' }) },
              ]}
              Link={NextLink}
            >
              <GraficoBarrasHorizontais
                dados={melhoresEPiores(ranking)}
                config={
                  visao === 'nota'
                    ? { nota: { label: 'Nota da Frota', color: 'var(--chart-3)' } }
                    : { excesso: { label: 'Em relação à meta (R$)', color: 'var(--chart-2)' } }
                }
                rotulo={
                  visao === 'nota' ? 'Nota das 3 melhores e 3 piores' : 'Gasto em relação à meta'
                }
                formato={visao === 'nota' ? 'numero' : 'moeda'}
                chaveCategoria="filial"
                series={[visao === 'nota' ? 'nota' : 'excesso']}
              />
            </ChartCard>
          </div>
        </div>
      )}
    </>
  );
}
