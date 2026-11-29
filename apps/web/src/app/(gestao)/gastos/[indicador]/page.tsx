import { EstadoVazio, PaginaCabecalho, type LinkComponent } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DetalheGastos } from '@/components/painel/detalhes';
import { ErroIndicadores } from '@/components/painel/estados';
import { FiltroPainel } from '@/components/painel/filtro-painel';
import { obterIndicadoresApi } from '@/lib/indicadores/cliente';
import { carregarPagina } from '@/lib/painel/pagina';
import { ROTULO_INDICADOR, ehIndicador } from '@/lib/painel/visoes';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Gastos' };
export const dynamic = 'force-dynamic';

const NextLink = Link as LinkComponent;

type Busca = Record<string, string | string[] | undefined>;

export default async function GastosPage({
  params,
  searchParams,
}: {
  params: Promise<{ indicador: string }>;
  searchParams: Promise<Busca>;
}) {
  const { indicador } = await params;
  if (!ehIndicador(indicador)) notFound();
  const { sessao, permitido } = await exigirEscopo('painel:ler');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê os gastos." />;

  const busca = await searchParams;
  const pagina = await carregarPagina(obterIndicadoresApi(), busca, sessao, new Date());

  return (
    <>
      <PaginaCabecalho
        titulo={ROTULO_INDICADOR[indicador]}
        subtitulo="Todas as visões do indicador e a tabela por local."
      />
      {pagina.ok ? (
        <>
          <FiltroPainel {...pagina.filtro} />
          <DetalheGastos ctx={pagina.ctx} indicador={indicador} Link={NextLink} />
        </>
      ) : (
        <ErroIndicadores />
      )}
    </>
  );
}
