import { AbasNav, EstadoVazio, PaginaCabecalho } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { COMPONENTES_ABA } from '@/components/cadastro/abas/registro';
import { abaAtiva, abasVisiveis, hrefAba } from '@/lib/cadastro/abas';
import { obterCadastroApi } from '@/lib/cadastro/cliente';
import { obterSessao } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Cadastro' };
export const dynamic = 'force-dynamic';

export default async function CadastroPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sessao = await obterSessao();
  const abas = abasVisiveis(sessao);
  if (!sessao || !abas.length)
    return (
      <EstadoVazio
        titulo="Sem permissão"
        descricao="Só a gestão de frota e o gestor de filial fazem cadastros."
      />
    );
  const busca = await searchParams;
  const ativa = abaAtiva(busca.aba, abas);
  const Aba = COMPONENTES_ABA[ativa]!;
  return (
    <>
      <PaginaCabecalho
        titulo="Cadastro"
        subtitulo="Pessoas, veículos, níveis de acesso, CRLV, filiais e postos."
      />
      <AbasNav
        rotulo="Seções do cadastro"
        ativo={ativa}
        Link={Link}
        itens={abas.map((a) => ({ id: a.id, rotulo: a.rotulo, href: hrefAba(a.id) }))}
      />
      <Aba sessao={sessao} api={obterCadastroApi('pagina')} busca={busca} />
    </>
  );
}
