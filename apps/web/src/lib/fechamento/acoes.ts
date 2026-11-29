'use server';
// Server Actions do fechamento mensal: fechar (fechamento:gerar) e reabrir (fechamento:aprovar).
// A permissão é conferida aqui e de novo na API, que grava `fechamento.fechado|reaberto`.
import { can, type Scope } from '@frota/auth';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { EstadoForm } from '../estado-form';
import { ApiError } from '../metas/api';
import { obterIndicadoresApi } from '../metas/cliente';
import { obterSessao } from '../sessao';

const base = {
  mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mês inválido.'),
  filial_id: z.uuid('Filial inválida.'),
};
const texto = (mensagem: string) =>
  z.string().trim().min(5, mensagem).max(500, 'Use até 500 caracteres.');

const fecharSchema = z.object({
  ...base,
  justificativa: z
    .union([z.literal(''), texto('Explique por que fechar com pendências.')])
    .optional()
    .transform((v) => v || undefined),
});
const reabrirSchema = z.object({ ...base, motivo: texto('Explique por que reabrir o mês.') });
const respostaSchema = z.object({ filial_id: z.string(), situacao: z.string() });

async function enviar(
  escopo: Scope,
  negado: string,
  schema: z.ZodType<Record<string, unknown>>,
  caminho: string,
  formData: FormData,
  sucesso: string,
): Promise<EstadoForm> {
  if (!can(await obterSessao(), escopo)) return { ok: false, mensagem: negado };
  const lido = schema.safeParse(Object.fromEntries(formData));
  if (!lido.success) {
    const erros = Object.fromEntries(
      lido.error.issues.map((i) => [String(i.path[0] ?? 'form'), i.message]),
    );
    return { ok: false, mensagem: 'Confira os campos.', erros };
  }
  try {
    await obterIndicadoresApi('acao').post(caminho, lido.data, respostaSchema);
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, mensagem: error.message };
    throw error;
  }
  revalidatePath('/fechamento');
  return { ok: true, mensagem: sucesso };
}

export async function fecharMesAcao(_anterior: EstadoForm, formData: FormData) {
  return enviar(
    'fechamento:gerar',
    'Seu perfil não fecha o mês.',
    fecharSchema,
    '/fechamentos/fechar',
    formData,
    'Mês fechado. Os totais e o SHA-256 do pacote ficaram gravados.',
  );
}

export async function reabrirMesAcao(_anterior: EstadoForm, formData: FormData) {
  return enviar(
    'fechamento:aprovar',
    'Seu perfil não reabre o mês.',
    reabrirSchema,
    '/fechamentos/reabrir',
    formData,
    'Mês reaberto para revisão.',
  );
}
