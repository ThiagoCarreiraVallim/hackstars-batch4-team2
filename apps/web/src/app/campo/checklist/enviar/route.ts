// POST /campo/checklist/enviar (multipart do navegador). Fino: a lógica está em lib/campo/checklist/envio.ts.
import { obterChecklistApi } from '@/lib/campo/checklist/api';
import { processarEnvio } from '@/lib/campo/checklist/envio';
import { obterSessao } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ ok: false, status: 400, mensagem: 'Envio inválido.' }, { status: 400 });
  }
  const r = await processarEnvio(form, {
    sessao: await obterSessao(),
    api: obterChecklistApi('acao'),
  });
  return Response.json(r, { status: r.ok ? 200 : r.status });
}
