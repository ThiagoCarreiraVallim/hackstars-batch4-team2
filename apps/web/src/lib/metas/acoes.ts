'use server';
// Server Action do "Editar metas". A permissão (veiculos:editar) é conferida aqui; a API
// confere de novo pelo escopo do token e grava a auditoria `meta.definida`.
import { can } from '@frota/auth';
import { revalidatePath } from 'next/cache';
import { obterSessao } from '../sessao';
import { ApiError, metaSchema } from './api';
import { obterIndicadoresApi } from './cliente';
import { lerFormularioMetas } from './formulario';

export interface EstadoMetas {
  ok: boolean | null;
  mensagem?: string;
  erros?: Record<string, string>;
}

export async function salvarMetasAcao(
  _anterior: EstadoMetas,
  formData: FormData,
): Promise<EstadoMetas> {
  if (!can(await obterSessao(), 'veiculos:editar')) {
    return { ok: false, mensagem: 'Seu perfil não pode editar metas.' };
  }
  const lido = lerFormularioMetas(formData);
  if (!lido.ok) return { ok: false, mensagem: 'Confira os campos destacados.', erros: lido.erros };
  const api = obterIndicadoresApi('acao');
  try {
    for (const meta of lido.metas) await api.put('/metas', meta, metaSchema);
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, mensagem: error.message };
    throw error;
  }
  revalidatePath('/metas');
  return { ok: true, mensagem: 'Metas salvas.' };
}
