import { responderArquivoEvidencia } from '@/lib/chamados-api/arquivo';
import { obterChamadosApi } from '@/lib/chamados-api/cliente';
import { obterSessao } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; evidenciaId: string }> },
) {
  const { id, evidenciaId } = await params;
  return responderArquivoEvidencia(await obterSessao(), obterChamadosApi('acao'), id, evidenciaId);
}
