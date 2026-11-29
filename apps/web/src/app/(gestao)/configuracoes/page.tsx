import { AbasNav, EstadoVazio, PaginaCabecalho, type LinkComponent } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SecaoChecklist, SecaoRegras, SecaoSubunidades } from '@/components/configuracoes/secoes';
import { EstadoErro } from '@/components/metas/estado-erro';
import {
  carregarChecklist,
  carregarRegras,
  carregarSubunidades,
  lerAba,
  lerTipo,
} from '@/lib/configuracoes/tela';
import { obterIndicadoresApi } from '@/lib/metas/cliente';
import { exigirEscopo } from '@/lib/permissao';
import { podeGerirWhatsapp } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Regras e checklist' };
export const dynamic = 'force-dynamic';

export default async function ConfiguracoesPage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string; tipo?: string; busca?: string; pagina?: string }>;
}) {
  const { sessao, permitido } = await exigirEscopo('veiculos:editar');
  if (!permitido) {
    if (podeGerirWhatsapp(sessao)) redirect('/configuracoes/whatsapp');
    return (
      <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não altera as configurações." />
    );
  }
  const busca = await searchParams;
  const aba = lerAba(busca.aba);
  const tipo = lerTipo(busca.tipo);
  const api = obterIndicadoresApi('pagina');
  const aqui =
    aba === 'regras'
      ? '/configuracoes'
      : `/configuracoes?aba=${aba}${aba === 'subunidades' ? `&tipo=${tipo}` : ''}`;

  let conteudo;
  if (aba === 'checklist') {
    const c = await carregarChecklist(api);
    conteudo = c.ok ? (
      <SecaoChecklist modelo={c.modelo} versoes={c.versoes} />
    ) : (
      <EstadoErro href={aqui} detalhe={c.erro} />
    );
  } else if (aba === 'subunidades') {
    const c = await carregarSubunidades(api, tipo);
    conteudo = c.ok ? (
      <SecaoSubunidades tipo={tipo} subunidades={c.subunidades} />
    ) : (
      <EstadoErro href={aqui} detalhe={c.erro} />
    );
  } else {
    const c = await carregarRegras(api, busca);
    conteudo = c.ok ? <SecaoRegras dados={c} /> : <EstadoErro href={aqui} detalhe={c.erro} />;
  }

  return (
    <>
      <PaginaCabecalho
        titulo="Regras e checklist"
        subtitulo="Regras de abastecimento e checklist padrão do grupo."
      />
      <AbasNav
        rotulo="Seções de configurações"
        ativo={aba}
        Link={Link as LinkComponent}
        itens={[
          { id: 'regras', rotulo: 'Regras de abastecimento', href: '/configuracoes' },
          { id: 'checklist', rotulo: 'Checklist', href: '/configuracoes?aba=checklist' },
          { id: 'subunidades', rotulo: 'Subunidades', href: '/configuracoes?aba=subunidades' },
          ...(podeGerirWhatsapp(sessao)
            ? [{ id: 'whatsapp', rotulo: 'WhatsApp', href: '/configuracoes/whatsapp' }]
            : []),
        ]}
      />
      {conteudo}
    </>
  );
}
