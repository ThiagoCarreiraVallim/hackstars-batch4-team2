import { obterSessao } from '@/lib/sessao';
import { executarAcaoWhatsapp } from '@/lib/whatsapp/servico';

// GET /api/whatsapp/status · POST /api/whatsapp/conectar · POST /api/whatsapp/desconectar
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ acao: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { acao } = await params;
  if (acao !== 'status') return Response.json({ erro: 'Rota não encontrada.' }, { status: 404 });
  return executarAcaoWhatsapp('status', await obterSessao());
}

export async function POST(_req: Request, { params }: Ctx) {
  const { acao } = await params;
  if (acao !== 'conectar' && acao !== 'desconectar')
    return Response.json({ erro: 'Rota não encontrada.' }, { status: 404 });
  return executarAcaoWhatsapp(acao, await obterSessao());
}
