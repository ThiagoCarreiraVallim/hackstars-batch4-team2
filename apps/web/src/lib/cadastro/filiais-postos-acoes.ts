'use server';

// Server Actions das abas Filiais e Postos e preços (#70). A permissão é conferida aqui e de
// novo na API (escopo veiculos:editar + papel gestao_frota); esconder a aba não basta.
import type { ProdutoPosto } from '@frota/domain';
import type { EstadoForm } from '../estado-form';
import { obterSessao } from '../sessao';
import { ApiError } from './filiais-postos-api';
import { obterFiliaisPostosApi } from './filiais-postos-cliente';
import { lerFormFilial, lerFormPosto, podeCorrigirFiliaisPostos } from './filiais-postos';

const SEM_PERMISSAO: EstadoForm = {
  ok: false,
  mensagem: 'Só a gestão de frota corrige filiais e postos.',
};
const CONFIRA = 'Confira os campos marcados.';
const FALHA = 'Não foi possível salvar agora. Tente de novo em instantes.';

const campos = (form: FormData): Record<string, string> =>
  Object.fromEntries(
    [...form.entries()].filter((e): e is [string, string] => typeof e[1] === 'string'),
  );

async function revalidar() {
  const { revalidatePath } = await import('next/cache');
  revalidatePath('/cadastro');
}

const falha = (e: unknown): EstadoForm => ({
  ok: false,
  mensagem: e instanceof ApiError ? e.message : FALHA,
});

export async function acaoCorrigirFilial(
  id: string,
  _anterior: EstadoForm,
  form: FormData,
): Promise<EstadoForm> {
  if (!podeCorrigirFiliaisPostos(await obterSessao())) return SEM_PERMISSAO;
  const lido = lerFormFilial(campos(form));
  if (!lido.ok) return { ok: false, mensagem: CONFIRA, erros: lido.erros };
  try {
    const filial = await obterFiliaisPostosApi('acao').corrigirFilial(id, lido.corpo);
    await revalidar();
    return { ok: true, mensagem: `Filial ${filial.nome} corrigida.` };
  } catch (e) {
    return falha(e);
  }
}

export async function acaoCorrigirPosto(
  id: string,
  atuais: Partial<Record<ProdutoPosto, number>>,
  _anterior: EstadoForm,
  form: FormData,
): Promise<EstadoForm> {
  if (!podeCorrigirFiliaisPostos(await obterSessao())) return SEM_PERMISSAO;
  const lido = lerFormPosto(campos(form), atuais);
  if (!lido.ok) return { ok: false, mensagem: CONFIRA, erros: lido.erros };
  try {
    const posto = await obterFiliaisPostosApi('acao').corrigirPosto(id, lido.corpo);
    await revalidar();
    return { ok: true, mensagem: `Posto ${posto.nome} corrigido.` };
  } catch (e) {
    return falha(e);
  }
}
