import { obterImportacaoApi } from '@/lib/importacao-api/cliente';
import { responderModelo } from '@/lib/importacao-api/modelo';
import { obterSessao } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ fonte: string }> }) {
  const { fonte } = await params;
  return responderModelo(fonte, await obterSessao(), () => obterImportacaoApi('acao'));
}
