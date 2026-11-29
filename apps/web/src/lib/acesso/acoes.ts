'use server';

// Server Actions do login por celular (#56). A senha temporária volta só no retorno da ação
// (estado do componente cliente): nunca em URL, cookie ou log.
import { can } from '@frota/auth';
import { redirect } from 'next/navigation';
import type { EstadoForm } from '../estado-form';
import { obterSessao } from '../sessao';
import { ApiError, type ResultadoReset } from './api';
import { obterAcessosApi } from './cliente';
import { destinoComHint, erroCelular, erroTrocaSenha, mensagemIdentificar } from './entrar';

const FALHA = 'Não foi possível concluir agora. Tente de novo em instantes.';

function mensagem(e: unknown): string {
  return e instanceof ApiError ? e.message : FALHA;
}

/** /entrar: resolve o celular e manda para o Logto com o código de acesso. */
export async function entrarComCelular(_anterior: EstadoForm, form: FormData): Promise<EstadoForm> {
  const celular = String(form.get('celular') ?? '');
  const invalido = erroCelular(celular);
  if (invalido) return { ok: false, mensagem: invalido };
  let destino: string;
  try {
    const r = await obterAcessosApi('acao').identificar(celular);
    const texto = mensagemIdentificar(r);
    if (texto || !r.loginHint) return { ok: false, mensagem: texto ?? FALHA };
    destino = destinoComHint(r.loginHint);
  } catch (e) {
    return { ok: false, mensagem: mensagem(e) };
  }
  redirect(destino);
}

/** /trocar-senha: grava a senha nova e volta à raiz (que decide /campo ou /painel). */
export async function trocarSenha(_anterior: EstadoForm, form: FormData): Promise<EstadoForm> {
  const nova = String(form.get('nova_senha') ?? '');
  const repetida = String(form.get('repetir_senha') ?? '');
  const invalido = erroTrocaSenha(nova, repetida);
  if (invalido) return { ok: false, mensagem: invalido };
  try {
    await obterAcessosApi('acao').trocarSenha(nova);
  } catch (e) {
    return { ok: false, mensagem: mensagem(e) };
  }
  redirect('/');
}

export type RespostaReset =
  { ok: true; resultado: ResultadoReset } | { ok: false; mensagem: string };

/** "Pessoas e senhas": gera a senha temporária (a API confere a área de quem pede). */
export async function resetarSenha(pessoaId: string): Promise<RespostaReset> {
  if (!can(await obterSessao(), 'acessos:resetar')) {
    return { ok: false, mensagem: 'Seu perfil não pode resetar senhas.' };
  }
  try {
    return { ok: true, resultado: await obterAcessosApi('acao').resetar(pessoaId) };
  } catch (e) {
    return { ok: false, mensagem: mensagem(e) };
  }
}
