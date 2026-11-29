'use server';
// Server Actions da tela de departamentos. A permissão é conferida aqui, no servidor; a API
// confere de novo pelo escopo do token.
import { can } from '@frota/auth';
import { revalidatePath } from 'next/cache';
import { obterSessao } from '../sessao';
import { ApiError } from '../usuarios/api';
import { DepartamentoApiError } from './api';
import { obterDepartamentosApi } from './cliente';
import { MSG_SEM_SETOR, lerNomeDepartamento } from './formulario';

export type ResultadoAcao =
  { ok: true } | { ok: false; erro: string; emUso?: { pessoas: number; veiculos: number } };

const SEM_PERMISSAO: ResultadoAcao = { ok: false, erro: 'Seu perfil não altera departamentos.' };

async function podeEditar() {
  return can(await obterSessao(), 'veiculos:editar');
}

async function podeDefinirSetores() {
  const sessao = await obterSessao();
  return can(sessao, 'veiculos:editar') || can(sessao, 'usuarios:gerir');
}

function falha(error: unknown): ResultadoAcao {
  if (error instanceof DepartamentoApiError && error.emUso) {
    return { ok: false, erro: error.message, emUso: error.emUso };
  }
  if (error instanceof ApiError) return { ok: false, erro: error.message };
  throw error;
}

export async function criarDepartamentoAcao(nome: string): Promise<ResultadoAcao> {
  if (!(await podeEditar())) return SEM_PERMISSAO;
  const lido = lerNomeDepartamento(nome);
  if (!lido.ok) return { ok: false, erro: lido.erro };
  try {
    await obterDepartamentosApi('acao').criar(lido.nome);
  } catch (error) {
    return falha(error);
  }
  revalidatePath('/departamentos');
  return { ok: true };
}

export async function renomearDepartamentoAcao(id: string, nome: string): Promise<ResultadoAcao> {
  if (!(await podeEditar())) return SEM_PERMISSAO;
  const lido = lerNomeDepartamento(nome);
  if (!lido.ok) return { ok: false, erro: lido.erro };
  try {
    await obterDepartamentosApi('acao').atualizar(id, { nome: lido.nome });
  } catch (error) {
    return falha(error);
  }
  revalidatePath('/departamentos');
  return { ok: true };
}

/** Descontinuar em uso devolve `emUso` para a tela pedir confirmação. */
export async function alterarSituacaoDepartamentoAcao(
  id: string,
  ativo: boolean,
  confirmar = false,
): Promise<ResultadoAcao> {
  if (!(await podeEditar())) return SEM_PERMISSAO;
  try {
    await obterDepartamentosApi('acao').atualizar(id, { ativo, confirmar });
  } catch (error) {
    return falha(error);
  }
  revalidatePath('/departamentos');
  return { ok: true };
}

export async function definirSetoresAcao(
  logtoId: string,
  departamentoIds: string[],
): Promise<ResultadoAcao> {
  if (!(await podeDefinirSetores())) {
    return { ok: false, erro: 'Seu perfil não define setores de gestores.' };
  }
  if (departamentoIds.length === 0) return { ok: false, erro: MSG_SEM_SETOR };
  try {
    await obterDepartamentosApi('acao').definirSetores(logtoId, departamentoIds);
  } catch (error) {
    return falha(error);
  }
  revalidatePath('/departamentos');
  return { ok: true };
}
