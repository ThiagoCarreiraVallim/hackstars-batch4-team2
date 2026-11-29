import { EstadoVazio, PaginaCabecalho, type LinkComponent } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DetalheBloqueios } from '@/components/painel/detalhes';
import { ErroIndicadores } from '@/components/painel/estados';
import { FiltroPainel } from '@/components/painel/filtro-painel';
import { obterIndicadoresApi } from '@/lib/indicadores/cliente';
import { carregarPagina } from '@/lib/painel/pagina';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Bloqueios' };
export const dynamic = 'force-dynamic';

const NextLink = Link as LinkComponent;

type Busca = Record<string, string | string[] | undefined>;

export default async function BloqueiosPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const { sessao, permitido } = await exigirEscopo('painel:ler');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê os bloqueios." />;

  const busca = await searchParams;
  const pagina = await carregarPagina(obterIndicadoresApi(), busca, sessao, new Date());

  return (
    <>
      <PaginaCabecalho
        titulo="Bloqueios"
        subtitulo="Tentativas de abastecimento recusadas no Prime, por regra, local, condutor e veículo."
      />
      {pagina.ok ? (
        <>
          <FiltroPainel {...pagina.filtro} />
          <DetalheBloqueios ctx={pagina.ctx} filtros={pagina.filtros} Link={NextLink} />
        </>
      ) : (
        <ErroIndicadores />
      )}
    </>
  );
}
