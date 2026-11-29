// POST /campo/emprestimo/:id/enviar (multipart do navegador). Fino: a lógica está em
// lib/emprestimos/envio.ts; a API confere se a pessoa é o executor designado.
import { obterEmprestimosApi } from '@/lib/emprestimos/cliente';
import { processarChecklistEmprestimo } from '@/lib/emprestimos/envio';
import { obterSessao } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await obterSessao()))
    return Response.json({ ok: false, mensagens: ['Entre de novo para enviar.'] }, { status: 401 });
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ ok: false, mensagens: ['Envio inválido.'] }, { status: 400 });
  }
  const { id } = await params;
  const r = await processarChecklistEmprestimo(form, id, obterEmprestimosApi('acao'));
  return Response.json(r, { status: r.ok ? 200 : r.status });
}
