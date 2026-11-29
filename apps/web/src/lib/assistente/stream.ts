// Cliente do turno no navegador: POST /api/assistente/chat (Route Handler do web, que repassa à
// API com o token no servidor) e leitura do SSE quadro a quadro, já validado pelo contrato de
// @frota/domain › assistente.ts. Quadro desconhecido ou fora do schema é descartado.
import { LeitorSse, lerEventoChat, type PedidoChat, type QuadroChat } from '@frota/domain';

export const ROTA_CHAT = '/api/assistente/chat';

/** Erro antes do stream abrir (403, 404, 429, 503…), com a mensagem da API para a tela. */
export class ErroChat extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ErroChat';
  }
}

const MSG_REDE = 'Sem conexão com o servidor. Confira a internet e tente de novo.';

/** Lê o corpo SSE e devolve os eventos válidos do contrato, na ordem. */
export async function* lerEventosChat(
  corpo: ReadableStream<Uint8Array>,
): AsyncGenerator<QuadroChat> {
  const leitor = new LeitorSse();
  const decodificador = new TextDecoder();
  const reader = corpo.getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      const texto = done
        ? decodificador.decode() + '\n\n'
        : decodificador.decode(value, { stream: true });
      for (const quadro of leitor.empurrar(texto)) {
        const evento = lerEventoChat(quadro);
        if (evento) yield evento;
      }
      if (done) return;
    }
  } finally {
    reader.releaseLock();
  }
}

/** Abre o turno e devolve os eventos; erro de status vira `ErroChat` com a mensagem da API. */
export async function abrirTurnoChat(
  pedido: PedidoChat,
  { http = fetch, signal }: { http?: typeof fetch; signal?: AbortSignal } = {},
): Promise<AsyncGenerator<QuadroChat>> {
  let res: Response;
  try {
    res = await http(ROTA_CHAT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify(pedido),
      signal,
    });
  } catch (erro) {
    if (signal?.aborted) throw erro;
    throw new ErroChat(0, MSG_REDE);
  }
  if (!res.ok || !res.body) {
    const corpo = (await res.json().catch(() => ({}))) as { message?: unknown };
    const mensagem =
      typeof corpo.message === 'string' && corpo.message
        ? corpo.message
        : `Não deu para falar com o assistente (${res.status}).`;
    throw new ErroChat(res.status, mensagem);
  }
  return lerEventosChat(res.body);
}
