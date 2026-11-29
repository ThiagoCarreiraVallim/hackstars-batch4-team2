import { EstadoVazio, PaginaCabecalho } from '@frota/ui';
import type { Metadata } from 'next';
import { VisaoPersonalizada } from '@/components/visao-personalizada/visao-personalizada';
import {
  indicadoresDaSessao,
  podeUsarVisao,
  visoesDaSessao,
} from '@/lib/visao-personalizada/cliente';
import { carregarPaginaVisao } from '@/lib/visao-personalizada/pagina';
import { obterSessao } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Visão personalizada' };
export const dynamic = 'force-dynamic';

type Busca = Record<string, string | string[] | undefined>;

export default async function VisaoPersonalizadaPage({
  searchParams,
}: {
  searchParams: Promise<Busca>;
}) {
  const sessao = await obterSessao();
  if (!sessao || !podeUsarVisao(sessao)) {
    return (
      <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não usa a visão personalizada." />
    );
  }
  const pagina = await carregarPaginaVisao({
    busca: await searchParams,
    agora: new Date(),
    simulada: sessao.simulada,
    indicadores: indicadoresDaSessao(sessao, 'pagina'),
    visoes: visoesDaSessao(sessao, 'pagina'),
  });
  return (
    <>
      <PaginaCabecalho
        titulo="Visão personalizada"
        subtitulo="Escolha o indicador, as linhas, as colunas e os filtros."
      />
      <VisaoPersonalizada {...pagina} />
    </>
  );
}
