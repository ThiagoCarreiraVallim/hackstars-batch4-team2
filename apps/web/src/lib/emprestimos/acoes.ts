'use server';
// Server Actions da tela de empréstimos. O papel é conferido aqui, no servidor; a API confere
// de novo (papéis da sessão e setores do gestor).
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { obterSessao } from '../sessao';
import { ApiError } from '../usuarios/api';
import { EmprestimoApiError, type Detalhe } from './api';
import { obterEmprestimosApi } from './cliente';
import { pedidoSchema, visaoDaSessao, type Visao } from './tela';

export type ResultadoAcao<T = undefined> =
  ({ ok: true } & (T extends undefined ? object : { dado: T })) | { ok: false; erros: string[] };

const SEM_PERMISSAO = { ok: false as const, erros: ['Seu perfil não faz isso nos empréstimos.'] };

async function visao(): Promise<Visao> {
  return visaoDaSessao((await obterSessao())?.papeis ?? []);
}

function falha(erro: unknown): { ok: false; erros: string[] } {
  if (erro instanceof EmprestimoApiError)
    return { ok: false, erros: erro.mensagens.length ? erro.mensagens : [erro.message] };
  if (erro instanceof ApiError) return { ok: false, erros: [erro.message] };
  throw erro;
}

const id = z.uuid();
const errosZod = (e: z.ZodError) => [...new Set(e.issues.map((i) => i.message))];

export async function pedirEmprestimoAcao(
  entrada: unknown,
): Promise<ResultadoAcao<{ codigo: string }>> {
  if (!(await visao()).pede) return SEM_PERMISSAO;
  const lido = pedidoSchema.safeParse(entrada);
  if (!lido.success) return { ok: false, erros: errosZod(lido.error) };
  try {
    const e = await obterEmprestimosApi('acao').pedir(lido.data);
    revalidatePath('/emprestimos');
    return { ok: true, dado: { codigo: e.codigo } };
  } catch (erro) {
    return falha(erro);
  }
}

export async function autorizarEmprestimoAcao(emprestimoId: string): Promise<ResultadoAcao> {
  if (!(await visao()).autoriza || !id.safeParse(emprestimoId).success) return SEM_PERMISSAO;
  try {
    await obterEmprestimosApi('acao').autorizar(emprestimoId, true);
  } catch (erro) {
    return falha(erro);
  }
  revalidatePath('/emprestimos');
  return { ok: true };
}

export async function recusarEmprestimoAcao(
  emprestimoId: string,
  motivo: string,
): Promise<ResultadoAcao> {
  if (!(await visao()).autoriza || !id.safeParse(emprestimoId).success) return SEM_PERMISSAO;
  const texto = motivo.trim();
  if (!texto) return { ok: false, erros: ['Informe o motivo da recusa.'] };
  try {
    await obterEmprestimosApi('acao').autorizar(emprestimoId, false, texto.slice(0, 500));
  } catch (erro) {
    return falha(erro);
  }
  revalidatePath('/emprestimos');
  return { ok: true };
}

export async function designarEmprestimoAcao(
  emprestimoId: string,
  etapa: 'saida' | 'devolucao',
  executorId: string,
): Promise<ResultadoAcao> {
  const v = await visao();
  if (!(v.pede || v.autoriza) || !id.safeParse(emprestimoId).success) return SEM_PERMISSAO;
  if (!id.safeParse(executorId).success)
    return { ok: false, erros: ['Escolha quem vai fazer o checklist.'] };
  if (etapa !== 'saida' && etapa !== 'devolucao') return SEM_PERMISSAO;
  try {
    await obterEmprestimosApi('acao').designar(emprestimoId, etapa, executorId);
  } catch (erro) {
    return falha(erro);
  }
  revalidatePath('/emprestimos');
  return { ok: true };
}

export async function cancelarEmprestimoAcao(emprestimoId: string): Promise<ResultadoAcao> {
  const v = await visao();
  if (!(v.pede || v.autoriza) || !id.safeParse(emprestimoId).success) return SEM_PERMISSAO;
  try {
    await obterEmprestimosApi('acao').cancelar(emprestimoId);
  } catch (erro) {
    return falha(erro);
  }
  revalidatePath('/emprestimos');
  return { ok: true };
}

export async function detalheEmprestimoAcao(emprestimoId: string): Promise<ResultadoAcao<Detalhe>> {
  if (!(await visao()).ve || !id.safeParse(emprestimoId).success) return SEM_PERMISSAO;
  try {
    return { ok: true, dado: await obterEmprestimosApi('acao').detalhe(emprestimoId) };
  } catch (erro) {
    return falha(erro);
  }
}
