'use server';
// Server Action da seção "Resumos no WhatsApp" (Minha conta, #104). A API confere o papel de
// novo e audita a mudança.
import { TIPOS_RESUMO, type TipoResumo } from '@frota/domain';
import { ApiError, type ResumosWhatsapp } from './api';
import { resumosDaSessao } from './cliente';

export type ResultadoResumo =
  { ok: true; mensagem: string; resumos: ResumosWhatsapp } | { ok: false; mensagem: string };

const ehTipo = (t: unknown): t is TipoResumo =>
  typeof t === 'string' && (TIPOS_RESUMO as readonly string[]).includes(t);

export async function alterarResumoAcao(tipo: unknown, ativo: unknown): Promise<ResultadoResumo> {
  if (!ehTipo(tipo) || typeof ativo !== 'boolean') {
    return { ok: false, mensagem: 'Pedido inválido.' };
  }
  try {
    const resumos = await resumosDaSessao('acao').alterar(tipo, ativo);
    const titulo = resumos.assinaturas.find((a) => a.tipo === tipo)?.titulo ?? 'Resumo';
    return {
      ok: true,
      mensagem: ativo ? `${titulo}: ligado.` : `${titulo}: desligado.`,
      resumos,
    };
  } catch (erro) {
    if (erro instanceof ApiError) return { ok: false, mensagem: erro.message };
    throw erro;
  }
}
