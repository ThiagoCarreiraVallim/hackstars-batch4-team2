import { obterSessao } from '@/lib/sessao';
import { executarAcaoWhatsapp } from '@/lib/whatsapp/servico';

// rotas fixas (sem [acao]): evita o passo de static paths do dev server
export const dynamic = 'force-dynamic';

export async function GET() {
  return executarAcaoWhatsapp('status', await obterSessao());
}
