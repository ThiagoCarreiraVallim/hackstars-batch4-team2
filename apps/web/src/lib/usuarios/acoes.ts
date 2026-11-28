'use server';
// Server Actions do formulário de usuários. A permissão é conferida aqui, no servidor; a
// API confere de novo pelo escopo do token.
import { can } from '@frota/auth';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { obterSessao } from '../sessao';
import { ApiError } from './api';
import { obterUsuariosApi } from './cliente';
import { lerAlteracaoUsuario, lerNovoUsuario, type Erros } from './formulario';

export interface EstadoFormulario {
  erro?: string;
  erros?: Erros;
  /** Valores digitados, para reabrir o formulário sem perder o preenchimento (sem a senha). */
  valores?: {
    username?: string;
    nome?: string;
    email?: string;
    papeis?: string[];
    suspenso?: boolean;
  };
}

function valoresDe(formData: FormData): NonNullable<EstadoFormulario['valores']> {
  return {
    username: String(formData.get('username') ?? ''),
    nome: String(formData.get('nome') ?? ''),
    email: String(formData.get('email') ?? ''),
    papeis: formData.getAll('papeis').map(String),
    suspenso: formData.get('suspenso') === 'on',
  };
}

async function permitido(): Promise<boolean> {
  return can(await obterSessao(), 'usuarios:gerir');
}

const SEM_PERMISSAO: EstadoFormulario = { erro: 'Seu perfil não pode gerir usuários.' };

function falhaDaApi(error: unknown, valores: EstadoFormulario['valores']): EstadoFormulario {
  if (error instanceof ApiError) return { erro: error.message, valores };
  throw error;
}

export async function criarUsuarioAcao(
  _anterior: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  if (!(await permitido())) return SEM_PERMISSAO;
  const valores = valoresDe(formData);
  const lido = lerNovoUsuario(formData);
  if (!lido.ok) return { erros: lido.erros, valores };
  try {
    await obterUsuariosApi('acao').criar(lido.dados);
  } catch (error) {
    return falhaDaApi(error, valores);
  }
  revalidatePath('/usuarios');
  redirect('/usuarios?ok=criado');
}

export async function atualizarUsuarioAcao(
  id: string,
  _anterior: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  if (!(await permitido())) return SEM_PERMISSAO;
  const valores = valoresDe(formData);
  const lido = lerAlteracaoUsuario(formData);
  if (!lido.ok) return { erros: lido.erros, valores };
  try {
    await obterUsuariosApi('acao').atualizar(id, lido.dados);
  } catch (error) {
    return falhaDaApi(error, valores);
  }
  revalidatePath('/usuarios');
  redirect('/usuarios?ok=atualizado');
}
