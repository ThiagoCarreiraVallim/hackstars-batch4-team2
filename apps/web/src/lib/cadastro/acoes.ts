'use server';

// Server Actions do /cadastro (#44). A senha temporária volta só no retorno da ação (estado do
// componente cliente): nunca em URL, cookie ou log.
import { revalidatePath } from 'next/cache';
import { obterSessao } from '../sessao';
import { ApiError } from './api';
import { podeCadastrar, podeCorrigir } from './abas';
import { obterCadastroApi } from './cliente';
import { lerPessoa, lerVeiculo } from './formulario';

export interface EstadoCadastro {
  ok: boolean | null;
  mensagem?: string;
  erros?: string[];
  /** Só no cadastro de pessoa: a senha temporária, mostrada uma vez. */
  senha?: { nome: string; senhaTemporaria: string; telefones: string[] };
  aviso?: string;
}

const FALHA = 'Não foi possível salvar agora. Tente de novo em instantes.';

function falha(e: unknown): EstadoCadastro {
  return { ok: false, erros: [e instanceof ApiError ? e.message : FALHA] };
}

async function exigir(regra: 'cadastrar' | 'corrigir'): Promise<EstadoCadastro | null> {
  const sessao = await obterSessao();
  const pode = regra === 'cadastrar' ? podeCadastrar(sessao) : podeCorrigir(sessao);
  return pode ? null : { ok: false, erros: ['Seu perfil não pode fazer esta alteração.'] };
}

export async function cadastrarPessoa(
  _anterior: EstadoCadastro,
  form: FormData,
): Promise<EstadoCadastro> {
  const negado = await exigir('cadastrar');
  if (negado) return negado;
  const leitura = lerPessoa(form, 'criar');
  if (!leitura.ok) return { ok: false, erros: leitura.erros };
  try {
    const r = await obterCadastroApi('acao').criarPessoa(leitura.corpo);
    revalidatePath('/cadastro');
    return {
      ok: true,
      mensagem: 'Pessoa cadastrada.',
      aviso: r.aviso,
      senha: r.senhaTemporaria
        ? { nome: r.nome, senhaTemporaria: r.senhaTemporaria, telefones: r.telefones }
        : undefined,
    };
  } catch (e) {
    return falha(e);
  }
}

export async function cadastrarVeiculo(
  _anterior: EstadoCadastro,
  form: FormData,
): Promise<EstadoCadastro> {
  const negado = await exigir('cadastrar');
  if (negado) return negado;
  const leitura = lerVeiculo(form, 'criar');
  if (!leitura.ok) return { ok: false, erros: leitura.erros };
  try {
    await obterCadastroApi('acao').criarVeiculo(leitura.corpo);
    revalidatePath('/cadastro');
    return { ok: true, mensagem: 'Veículo cadastrado.' };
  } catch (e) {
    return falha(e);
  }
}

export async function corrigirPessoa(
  id: string,
  _anterior: EstadoCadastro,
  form: FormData,
): Promise<EstadoCadastro> {
  const negado = await exigir('corrigir');
  if (negado) return negado;
  const leitura = lerPessoa(form, 'corrigir');
  if (!leitura.ok) return { ok: false, erros: leitura.erros };
  try {
    const r = await obterCadastroApi('acao').corrigirPessoa(id, leitura.corpo);
    revalidatePath('/cadastro');
    return { ok: true, mensagem: 'Cadastro corrigido.', aviso: r.aviso };
  } catch (e) {
    return falha(e);
  }
}

export async function corrigirVeiculo(
  id: string,
  _anterior: EstadoCadastro,
  form: FormData,
): Promise<EstadoCadastro> {
  const negado = await exigir('corrigir');
  if (negado) return negado;
  const leitura = lerVeiculo(form, 'corrigir');
  if (!leitura.ok) return { ok: false, erros: leitura.erros };
  try {
    await obterCadastroApi('acao').corrigirVeiculo(id, leitura.corpo);
    revalidatePath('/cadastro');
    return { ok: true, mensagem: 'Veículo corrigido.' };
  } catch (e) {
    return falha(e);
  }
}
