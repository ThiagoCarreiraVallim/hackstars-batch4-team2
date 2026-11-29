// Route Handlers do assistente (/api/assistente/*): conferem a sessão, validam o corpo (R7) e
// falam com a API com o token no servidor. O turno do chat volta ao navegador como o SSE da API,
// byte a byte; fechar a aba cancela o pedido para a API (o `signal` do Request).
import { podeUsarAssistente, pedidoChatSchema } from '@frota/domain';
import type { Sessao } from '../sessao';
import { ApiError, type AssistenteApi } from './api';

export const MSG_SEM_PERFIL = 'Seu perfil não usa o assistente.';

const SEM_CACHE = { 'cache-control': 'no-store' };

export const CABECALHOS_SSE = {
  'content-type': 'text/event-stream; charset=utf-8',
  'cache-control': 'no-cache, no-transform',
  'x-accel-buffering': 'no',
};

export function jsonErro(status: number, message: string): Response {
  return Response.json({ message }, { status, headers: SEM_CACHE });
}

export function podeConversar(sessao: Pick<Sessao, 'papeis'> | null): boolean {
  return !!sessao && podeUsarAssistente(sessao.papeis);
}

function deErro(erro: unknown): Response {
  if (erro instanceof ApiError) {
    const status = erro.status === 401 ? 403 : erro.status >= 400 ? erro.status : 502;
    return jsonErro(status, erro.message);
  }
  return jsonErro(502, 'Não deu para falar com o assistente agora. Tente de novo.');
}

export async function responderChat(
  sessao: Pick<Sessao, 'papeis'> | null,
  api: Pick<AssistenteApi, 'abrirTurno'>,
  req: Request,
): Promise<Response> {
  if (!podeConversar(sessao)) return jsonErro(403, MSG_SEM_PERFIL);
  const corpo: unknown = await req.json().catch(() => null);
  const pedido = pedidoChatSchema.safeParse(corpo);
  if (!pedido.success) {
    return jsonErro(400, pedido.error.issues[0]?.message ?? 'Pedido inválido.');
  }
  try {
    const res = await api.abrirTurno(pedido.data, req.signal);
    if (!res.body) return jsonErro(502, 'O assistente não respondeu.');
    return new Response(res.body, { status: 200, headers: CABECALHOS_SSE });
  } catch (erro) {
    if (req.signal.aborted) return new Response(null, { status: 499 });
    return deErro(erro);
  }
}

export async function responderLista(
  sessao: Pick<Sessao, 'papeis'> | null,
  api: Pick<AssistenteApi, 'listar'>,
): Promise<Response> {
  if (!podeConversar(sessao)) return jsonErro(403, MSG_SEM_PERFIL);
  try {
    return Response.json(await api.listar(), { headers: SEM_CACHE });
  } catch (erro) {
    return deErro(erro);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function responderConversa(
  sessao: Pick<Sessao, 'papeis'> | null,
  api: Pick<AssistenteApi, 'conversa'>,
  id: string,
): Promise<Response> {
  if (!podeConversar(sessao)) return jsonErro(403, MSG_SEM_PERFIL);
  if (!UUID.test(id)) return jsonErro(404, 'Conversa não encontrada.');
  try {
    return Response.json(await api.conversa(id), { headers: SEM_CACHE });
  } catch (erro) {
    return deErro(erro);
  }
}
