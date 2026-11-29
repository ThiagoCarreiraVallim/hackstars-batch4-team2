'use server';
// Server Actions do formulário de usuários. A permissão é conferida aqui, no servidor; a
// API confere de novo pelo escopo do token.
import { can } from '@frota/auth';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { obterSessao } from '../sessao';
import { ApiError } from './api';
import { obterUsuariosApi } from './cliente';
import { lerSetores } from '../departamentos/formulario';
import { lerAlteracaoUsuario, lerNovoUsuario, type Erros } from './formulario';

export interface EstadoFormulario {
  erro?: string;
  erros?: Erros;
  /** Valores digitados, para reabrir o formulário sem perder o preenchimento (sem a senha). */
  valores?: {
    username?: string;
    nome?: string;
    email?: string;
    /** WhatsApp do agente digitado (não o atual, que vem mascarado da API). */
    telefone?: string;
    papeis?: string[];
    suspenso?: boolean;
    /** Setores do gestor de filial (C4). */
    departamentos?: string[];
  };
}

function valoresDe(formData: FormData): NonNullable<EstadoFormulario['valores']> {
  return {
    username: String(formData.get('username') ?? ''),
    nome: String(formData.get('nome') ?? ''),
    email: String(formData.get('email') ?? ''),
    telefone: String(formData.get('telefone') ?? ''),
    papeis: formData.getAll('papeis').map(String),
    suspenso: formData.get('suspenso') === 'on',
    departamentos: lerSetores(formData),
  };
}

/** Depois de salvar o usuário: grava os setores do gestor de filial (PUT .../departamentos). */
async function salvarSetores(
  id: string,
  setores: string[] | null,
  valores: EstadoFormulario['valores'],
): Promise<EstadoFormulario | null> {
  if (!setores) return null;
  try {
    await obterUsuariosApi('acao').definirDepartamentos(id, setores);
    return null;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return {
      erro: `O usuário foi salvo, mas os setores não: ${error.message} Abra o usuário e salve de novo.`,
      valores,
    };
  }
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
  let id: string;
  try {
    id = (await obterUsuariosApi('acao').criar(lido.dados)).id;
  } catch (error) {
    return falhaDaApi(error, valores);
  }
  revalidatePath('/usuarios');
  const falhaSetores = await salvarSetores(id, lido.setores, valores);
  if (falhaSetores) return falhaSetores;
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
  const falhaSetores = await salvarSetores(id, lido.setores, valores);
  if (falhaSetores) return falhaSetores;
  redirect('/usuarios?ok=atualizado');
}
