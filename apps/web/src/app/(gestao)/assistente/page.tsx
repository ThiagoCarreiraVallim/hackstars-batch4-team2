import { EstadoVazio } from '@frota/ui';
import type { Metadata } from 'next';
import { ChatAssistente } from '@/components/assistente/chat-assistente';
import { obterAssistenteApi } from '@/lib/assistente/cliente';
import { MSG_SEM_PERFIL, podeConversar } from '@/lib/assistente/repasse';
import { sugestoesPorPapel } from '@/lib/assistente/sugestoes';
import { carregarTelaAssistente } from '@/lib/assistente/tela';
import { opcoesFiltroGlobal } from '@/lib/filtro-global/opcoes';
import { menuGestao } from '@/lib/navegacao';
import { obterSessao } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Assistente' };
export const dynamic = 'force-dynamic';

export default async function AssistentePage({
  searchParams,
}: {
  searchParams: Promise<{ conversa?: string | string[] }>;
}) {
  const sessao = await obterSessao();
  if (!sessao || !podeConversar(sessao))
    return <EstadoVazio titulo="Sem permissão" descricao={MSG_SEM_PERFIL} />;

  const { conversa } = await searchParams;
  const id = Array.isArray(conversa) ? conversa[0] : conversa;
  const tela = await carregarTelaAssistente(obterAssistenteApi('pagina'), id, opcoesFiltroGlobal);

  return (
    <ChatAssistente
      key={tela.conversa?.id ?? 'nova'}
      conversas={tela.conversas}
      erroLista={tela.erroLista}
      conversa={tela.conversa}
      erroConversa={tela.erroConversa}
      sugestoes={sugestoesPorPapel(sessao.papeis)}
      permitidos={menuGestao(sessao).map((i) => i.href)}
      nomes={tela.nomes}
    />
  );
}
