import { obterSessao } from '@/lib/sessao';
import { executarAcaoWhatsapp } from '@/lib/whatsapp/servico';

export const dynamic = 'force-dynamic';

export async function POST() {
  return executarAcaoWhatsapp('desconectar', await obterSessao());
}
