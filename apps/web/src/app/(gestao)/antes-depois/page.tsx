import { EstadoVazio, PaginaCabecalho } from '@frota/ui';
import type { Metadata } from 'next';
import { ComparativoProcessos } from '@/components/antes-depois/comparativo-processos';
import { TabelaMelhorias } from '@/components/antes-depois/tabela-melhorias';
import { EstadoErro } from '@/components/metas/estado-erro';
import { semVeiculos } from '@/lib/antes-depois/linhas';
import { processoPorId } from '@/lib/antes-depois/processos';
import { carregarAntesDepois, type BuscaAntesDepois } from '@/lib/antes-depois/tela';
import { obterIndicadoresApi } from '@/lib/metas/cliente';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Antes × Depois' };
export const dynamic = 'force-dynamic';

export default async function AntesDepoisPage({
  searchParams,
}: {
  searchParams: Promise<BuscaAntesDepois>;
}) {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido) return <EstadoVazio titulo="Sem permissão" />;
  const busca = await searchParams;
  const tela = await carregarAntesDepois(obterIndicadoresApi('pagina'), busca);

  return (
    <>
      <PaginaCabecalho
        titulo="Antes × Depois"
        subtitulo="O que já é medido pelo uso do sistema e o que ainda é meta."
      />
      {!tela.ok ? (
        <EstadoErro href="/antes-depois" detalhe={tela.erro} />
      ) : semVeiculos(tela.indicadores) ? (
        <EstadoVazio titulo="Sem veículos no escopo." />
      ) : (
        <TabelaMelhorias indicadores={tela.indicadores} />
      )}
      <ComparativoProcessos processo={processoPorId(busca.processo)} />
    </>
  );
}
