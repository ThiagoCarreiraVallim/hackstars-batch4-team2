import { EstadoVazio, PaginaCabecalho, type LinkComponent } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErroIndicadores } from '@/components/painel/estados';
import { FiltroPainel } from '@/components/painel/filtro-painel';
import { PainelConteudo } from '@/components/painel/painel-conteudo';
import { obterIndicadoresApi } from '@/lib/indicadores/cliente';
import { carregarPagina } from '@/lib/painel/pagina';
import { ehAba, secoesVisiveis } from '@/lib/painel/secoes';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Painel da frota' };
export const dynamic = 'force-dynamic';

const NextLink = Link as LinkComponent;

type Busca = Record<string, string | string[] | undefined>;

export default async function PainelPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const { sessao, permitido } = await exigirEscopo('painel:ler');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê o painel." />;

  const busca = await searchParams;
  const pagina = await carregarPagina(obterIndicadoresApi(), busca, sessao, new Date());
  const aba = typeof busca.aba === 'string' && ehAba(busca.aba) ? busca.aba : 'resumo';

  return (
    <>
      <PaginaCabecalho
        titulo="Painel da frota"
        subtitulo="Combustível e bloqueios do Prime (dados pseudonimizados); manutenção e locação do orçamento realizado."
      />
      {pagina.ok ? (
        <>
          <FiltroPainel {...pagina.filtro} />
          <PainelConteudo
            ctx={pagina.ctx}
            aba={aba}
            secoes={secoesVisiveis(sessao?.papeis ?? [], pagina.escopo.travado)}
            Link={NextLink}
          />
        </>
      ) : (
        <ErroIndicadores />
      )}
    </>
  );
}
