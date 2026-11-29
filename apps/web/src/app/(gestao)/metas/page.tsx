import {
  AvisoSimulado,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ChartCard,
  EstadoVazio,
  PaginaCabecalho,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type LinkComponent,
} from '@frota/ui';
import { can } from '@frota/auth';
import type { Metadata } from 'next';
import Link from 'next/link';
import { EditarMetas } from '@/components/metas/editar-metas';
import { EstadoErro } from '@/components/metas/estado-erro';
import { FiltroBarUrl } from '@/components/metas/filtro-bar-url';
import { GraficoSerieTempo } from '@/components/metas/grafico-serie-tempo';
import { MetaRow } from '@/components/metas/meta-row';
import { salvarMetasAcao } from '@/lib/metas/acoes';
import {
  cardsPorDepartamento,
  resultadoPorFilial,
  serieMensal,
  varianteChecklist,
  varianteGasto,
} from '@/lib/metas/agregar';
import { obterIndicadoresApi } from '@/lib/metas/cliente';
import { hrefCom, mesAtualMt, type Busca } from '@/lib/metas/filtros';
import { VISOES_METAS, lerVisaoMetas, seriesDaVisao } from '@/lib/metas/visoes';
import { carregarTelaMetas, selectsDoFiltro } from '@/lib/metas/tela';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Metas e resultado' };
export const dynamic = 'force-dynamic';

const NextLink = Link as LinkComponent;
const pctTexto = (p: number | null) => (p === null ? '—' : `${p}%`);

export default async function MetasPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const { sessao, permitido } = await exigirEscopo('painel:ler');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê as metas." />;
  const busca = await searchParams;
  const agora = new Date();
  const tela = await carregarTelaMetas(obterIndicadoresApi('pagina'), busca, agora);
  const href = (m: Record<string, string | undefined>) => hrefCom('/metas', busca, m);
  if (!tela.ok)
    return (
      <>
        <PaginaCabecalho titulo="Metas e resultado" />
        <EstadoErro href={href({})} detalhe={tela.erro} />
      </>
    );

  const { resultado, filtros } = tela;
  const visao = lerVisaoMetas(busca.visao);
  const grafico = seriesDaVisao(visao, resultado.linhas);
  const vazio = resultado.linhas.length === 0;
  const simulado = resultado.simulado || resultado.origem.manutencao === 'simulado';
  const usuario = sessao?.nome ?? 'anonimo';

  return (
    <>
      <PaginaCabecalho
        titulo="Metas e resultado"
        subtitulo={`${tela.rotuloPeriodo} · combustível do Prime, manutenção da planilha do cliente`}
        acoes={
          <>
            {simulado && <AvisoSimulado />}
            {can(sessao, 'veiculos:editar') && (
              <EditarMetas
                filiais={tela.opcoes.filiais}
                departamentos={tela.opcoes.departamentos}
                metas={tela.metas}
                mes={mesAtualMt(agora)}
                acao={salvarMetasAcao}
              />
            )}
          </>
        }
      />
      <FiltroBarUrl periodo={filtros.periodo} filtros={selectsDoFiltro(tela.opcoes, filtros)} />

      {vazio ? (
        <EstadoVazio titulo="Sem dados no período." descricao="Troque o período ou os filtros." />
      ) : (
        <>
          <ChartCard
            titulo="Tendência das metas"
            descricao={grafico.dica}
            visao={visao}
            visoes={VISOES_METAS.map((v) => ({ ...v, href: href({ visao: v.valor }) }))}
            Link={NextLink}
          >
            <GraficoSerieTempo
              key={visao}
              id={`metas-${visao}`}
              usuario={usuario}
              rotulo={`Tendência das metas: ${grafico.titulo}`}
              dados={serieMensal(resultado.linhas, tela.meses)}
              series={grafico.series}
              padrao={grafico.padrao}
              formato="percentual"
              meta={grafico.meta}
              rotuloMeta="Meta"
            />
          </ChartCard>

          {tela.umaFilial ? (
            <section
              aria-label="Metas por departamento"
              className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
            >
              {cardsPorDepartamento(resultado.linhas).map((c) => (
                <Card key={c.chave} className="gap-4">
                  <CardHeader>
                    <CardTitle className="text-base text-ink">
                      <h2>{c.departamento}</h2>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    {c.linhas.map((l) => (
                      <MetaRow key={l.rotulo} {...l} />
                    ))}
                  </CardContent>
                </Card>
              ))}
            </section>
          ) : (
            <Card className="gap-3">
              <CardHeader>
                <CardTitle className="text-base text-ink">
                  <h2>Metas por filial · {tela.rotuloPeriodo}</h2>
                </CardTitle>
              </CardHeader>
              <CardContent className="px-2 sm:px-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Filial</TableHead>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Cidade</TableHead>
                      <TableHead>Combustível</TableHead>
                      <TableHead>Manutenção</TableHead>
                      <TableHead>Custo por km</TableHead>
                      <TableHead>Checklists em dia</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {resultadoPorFilial(resultado.linhas).map((f) => (
                      <TableRow key={f.filialId}>
                        <TableCell className="font-medium">
                          <Link
                            href={href({ filial: f.filialId })}
                            className="inline-flex min-h-11 items-center text-primary hover:underline"
                          >
                            {f.filial}
                          </Link>
                        </TableCell>
                        <TableCell>{f.empresa ?? '—'}</TableCell>
                        <TableCell>{f.cidade}</TableCell>
                        {[f.pct.combustivel, f.pct.manutencao, f.pct.custoKm].map((p, i) => (
                          <TableCell key={i}>
                            <Badge variant={varianteGasto(p)} className="tabular-nums">
                              {pctTexto(p)}
                            </Badge>
                          </TableCell>
                        ))}
                        <TableCell>
                          <Badge
                            variant={varianteChecklist(f.pct.checklists, f.pct.metaChecklist)}
                            className="tabular-nums"
                          >
                            {pctTexto(f.pct.checklists)}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </>
  );
}
