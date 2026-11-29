import { obterAssistenteApi } from '@/lib/assistente/cliente';
import { responderChat } from '@/lib/assistente/repasse';
import { obterSessao } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

/** Um turno do assistente em SSE (repasse do POST /assistente/chat da API). */
export async function POST(req: Request) {
  return responderChat(await obterSessao(), obterAssistenteApi('acao'), req);
}
