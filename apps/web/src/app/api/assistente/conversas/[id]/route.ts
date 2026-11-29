import { obterAssistenteApi } from '@/lib/assistente/cliente';
import { responderConversa } from '@/lib/assistente/repasse';
import { obterSessao } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return responderConversa(await obterSessao(), obterAssistenteApi('acao'), id);
}
