import { can } from '@frota/auth';
import { obterSessao } from '@/lib/sessao';
import { respostaCrlv } from '@/lib/veiculos-api/paginas';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return respostaCrlv(id, can(await obterSessao(), 'documentos:ler'));
}
