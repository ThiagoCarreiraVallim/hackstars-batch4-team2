// POST /campo/checklist/pre-validar (multipart: uma foto). Fino: a lógica está em
// lib/campo/checklist/pre-validacao-servidor.ts.
import { obterChecklistApi } from '@/lib/campo/checklist/api';
import { processarPreValidacao } from '@/lib/campo/checklist/pre-validacao-servidor';
import { obterSessao } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ ok: false, status: 400, mensagem: 'Envio inválido.' }, { status: 400 });
  }
  const r = await processarPreValidacao(form, {
    sessao: await obterSessao(),
    api: obterChecklistApi('acao'),
  });
  return Response.json(r, { status: r.ok ? 200 : r.status });
}
