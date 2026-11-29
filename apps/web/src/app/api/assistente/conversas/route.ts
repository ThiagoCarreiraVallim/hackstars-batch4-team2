import { obterAssistenteApi } from '@/lib/assistente/cliente';
import { responderLista } from '@/lib/assistente/repasse';
import { obterSessao } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

export async function GET() {
  return responderLista(await obterSessao(), obterAssistenteApi('acao'));
}
