import { AbasNav, EstadoVazio, PaginaCabecalho } from '@frota/ui';
import type { Metadata } from 'next';
import { AbaFiliais } from '@/components/cadastro/aba-filiais';
import { AbaPostos } from '@/components/cadastro/aba-postos';
import { ABAS_FILIAIS_POSTOS, podeCorrigirFiliaisPostos } from '@/lib/cadastro/filiais-postos';
import { obterFiliaisPostosApi } from '@/lib/cadastro/filiais-postos-cliente';
import { carregarAba, lerAba } from '@/lib/cadastro/filiais-postos-dados';
import { obterSessao } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Cadastro' };
export const dynamic = 'force-dynamic';

// Casca mínima de abas do Cadastro. A #44 traz a casca completa (Pessoas e Veículos); as abas
// Filiais e Postos e preços (#70) ficam em components/cadastro/aba-*.tsx.
export default async function CadastroPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sessao = await obterSessao();
  if (!podeCorrigirFiliaisPostos(sessao))
    return <EstadoVazio titulo="Sem permissão" descricao="O Cadastro é da gestão de frota." />;

  const aba = lerAba((await searchParams).aba);
  const dados = await carregarAba(obterFiliaisPostosApi('pagina'), aba);

  return (
    <>
      <PaginaCabecalho titulo="Cadastro" subtitulo="Filiais, postos e preço do litro" />
      <AbasNav
        rotulo="Abas do cadastro"
        ativo={aba}
        itens={ABAS_FILIAIS_POSTOS.map((a) => ({
          id: a.id,
          rotulo: a.rotulo,
          href: `/cadastro?aba=${a.id}`,
        }))}
      />
      {'erro' in dados ? (
        <EstadoVazio titulo="Falha ao carregar" descricao={dados.erro} />
      ) : dados.aba === 'filiais' ? (
        <AbaFiliais filiais={dados.filiais} empresas={dados.empresas} />
      ) : (
        <AbaPostos postos={dados.postos} />
      )}
    </>
  );
}
