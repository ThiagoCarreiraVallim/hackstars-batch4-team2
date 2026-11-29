'use server';
// Server Action "Aprovar desvio" da conciliação. A permissão (fechamento:gerar) é conferida aqui
// e de novo na API, que grava a auditoria `conciliacao.aprovada`.
import { can } from '@frota/auth';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { EstadoForm } from '../estado-form';
import { ApiError } from '../metas/api';
import { obterIndicadoresApi } from '../metas/cliente';
import { obterSessao } from '../sessao';

const formSchema = z.object({
  veiculo_id: z.uuid('Veículo inválido.'),
  mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mês inválido.'),
  justificativa: z
    .string()
    .trim()
    .min(5, 'Explique em poucas palavras por que o desvio está certo.')
    .max(500, 'Use até 500 caracteres.'),
  tolerancia_pct: z.coerce.number().min(1).max(100).default(10),
});

const respostaSchema = z.object({ veiculo_id: z.string(), aprovado_por: z.string() });

export async function aprovarConciliacaoAcao(
  _anterior: EstadoForm,
  formData: FormData,
): Promise<EstadoForm> {
  if (!can(await obterSessao(), 'fechamento:gerar')) {
    return { ok: false, mensagem: 'Seu perfil não aprova desvios de km.' };
  }
  const lido = formSchema.safeParse(Object.fromEntries(formData));
  if (!lido.success) {
    const erros = Object.fromEntries(
      lido.error.issues.map((i) => [String(i.path[0] ?? 'form'), i.message]),
    );
    return { ok: false, mensagem: 'Confira os campos.', erros };
  }
  try {
    await obterIndicadoresApi('acao').post('/conciliacao/aprovacoes', lido.data, respostaSchema);
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, mensagem: error.message };
    throw error;
  }
  revalidatePath('/conciliacao');
  return { ok: true, mensagem: 'Desvio aprovado. A decisão ficou na auditoria.' };
}
