'use server';

// Server Actions da tela /importacao (F02, issue #51). A permissão é conferida aqui, no
// servidor; a API confere de novo pelo escopo do token. O arquivo vai à API como multipart,
// com o token só no servidor.
import { revalidatePath } from 'next/cache';
import { ApiError, type Filial, type ResultadoEnvio } from './importacao-api/api';
import { obterImportacaoApi } from './importacao-api/cliente';
import {
  SEM_PERMISSAO_IMPORTAR,
  SEM_PERMISSAO_MAPA,
  lerCidadeFilial,
  lerEnvio,
  montarMultipart,
  podeEditarMapa,
  podeImportar,
} from './importacao-api/formulario';
import { obterSessao } from './sessao';

export type Resposta<T> = { ok: true; resultado: T } | { ok: false; mensagem: string };

const FALHA = 'Não foi possível concluir agora. Tente de novo em instantes.';

function falha(e: unknown): { ok: false; mensagem: string } {
  if (e instanceof ApiError) return { ok: false, mensagem: e.message };
  console.error('[importacao]', e instanceof Error ? e.message : e);
  return { ok: false, mensagem: FALHA };
}

async function enviar(form: FormData, aplicar: boolean): Promise<Resposta<ResultadoEnvio>> {
  if (!podeImportar(await obterSessao())) return { ok: false, mensagem: SEM_PERMISSAO_IMPORTAR };
  const lido = lerEnvio(form);
  if (!lido.ok) return lido;
  try {
    const resultado = await obterImportacaoApi('acao').enviar(montarMultipart(lido.dados, aplicar));
    if (resultado.aplicada) revalidatePath('/importacao');
    return { ok: true, resultado };
  } catch (e) {
    return falha(e);
  }
}

/** "Validar": só a prévia (nada é gravado além do registro da importação). */
export async function validarImportacao(form: FormData): Promise<Resposta<ResultadoEnvio>> {
  return enviar(form, false);
}

/** "Aplicar": grava as linhas válidas do mesmo arquivo. */
export async function aplicarImportacao(form: FormData): Promise<Resposta<ResultadoEnvio>> {
  return enviar(form, true);
}

/** Mapa de unidades: cidade e UF de uma filial (PATCH /filiais/:id). */
export async function salvarCidadeFilial(form: FormData): Promise<Resposta<Filial>> {
  if (!podeEditarMapa(await obterSessao())) return { ok: false, mensagem: SEM_PERMISSAO_MAPA };
  const lido = lerCidadeFilial(form);
  if (!lido.ok) return lido;
  const { id, cidade, uf } = lido.dados;
  try {
    const resultado = await obterImportacaoApi('acao').atualizarFilial(id, { cidade, uf });
    revalidatePath('/importacao');
    return { ok: true, resultado };
  } catch (e) {
    return falha(e);
  }
}
