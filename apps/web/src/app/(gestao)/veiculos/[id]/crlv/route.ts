import { baixarCrlv } from '@/lib/cadastro/crlv';
import { obterCadastroApi } from '@/lib/cadastro/cliente';

export const dynamic = 'force-dynamic';

/** "Baixar CRLV": aceita o id ou a placa; a API confere a permissão e audita. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return baixarCrlv(decodeURIComponent(id), obterCadastroApi('acao'));
}
