// Um turno do chat: abre o stream, despacha cada evento para o reducer e transforma falha em
// mensagem para a pessoa. Fica fora do componente para o fluxo ser testado sem DOM.
import type { PedidoChat } from '@frota/domain';
import type { AcaoChat } from './estado';
import { ErroChat, abrirTurnoChat } from './stream';

export const MSG_CAIU = 'A conexão caiu no meio da resposta. Tente de novo.';

export interface ResultadoTurno {
  conversaId?: string;
  /** Status do `done`; `cancelado` = a pessoa parou; `falhou` = erro antes ou durante. */
  status: 'completed' | 'interrupted' | 'error' | 'cancelado' | 'falhou';
}

export async function executarTurno(
  pedido: PedidoChat,
  despachar: (acao: AcaoChat) => void,
  { http, signal }: { http?: typeof fetch; signal?: AbortSignal } = {},
): Promise<ResultadoTurno> {
  let conversaId = pedido.conversaId;
  let terminou: ResultadoTurno['status'] | null = null;
  try {
    const eventos = await abrirTurnoChat(pedido, { http, signal });
    for await (const quadro of eventos) {
      if (quadro.evento === 'start') conversaId = quadro.dados.conversationId;
      despachar({ tipo: 'evento', quadro });
      if (quadro.evento === 'done') terminou = quadro.dados.status;
    }
  } catch (erro) {
    if (signal?.aborted) {
      despachar({ tipo: 'parar' });
      return { conversaId, status: 'cancelado' };
    }
    despachar({ tipo: 'falhar', mensagem: erro instanceof ErroChat ? erro.message : MSG_CAIU });
    return { conversaId, status: 'falhou' };
  }
  if (!terminou) {
    // o stream fechou sem `done`: a resposta pode estar pela metade
    despachar({ tipo: 'falhar', mensagem: MSG_CAIU });
    return { conversaId, status: 'falhou' };
  }
  return { conversaId, status: terminou };
}
