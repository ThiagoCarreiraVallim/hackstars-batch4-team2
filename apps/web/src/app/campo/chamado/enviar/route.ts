// Envio do "Abrir chamado" do /campo (multipart). Fino: a lógica fica em lib/campo/chamados.ts.
import { obterCampoApi } from '@/lib/campo/api';
import { enviarChamado } from '@/lib/campo/chamados';
import { obterContextoCampo } from '@/lib/campo/contexto';
import { obterSessao } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const r = await enviarChamado({
    form,
    sessao: await obterSessao(),
    obterCtx: obterContextoCampo,
    api: obterCampoApi('acao'),
  });
  return Response.json(r.corpo, { status: r.status });
}
