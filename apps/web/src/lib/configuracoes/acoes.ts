'use server';
// Server Actions de /configuracoes. A permissão (veiculos:editar) é conferida aqui, no
// servidor; a API confere de novo pelo escopo do token e grava a auditoria.
import { can } from '@frota/auth';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { EstadoForm } from '../estado-form';
import { obterSessao } from '../sessao';
import { ApiError, ConfiguracoesApiError, type CorpoNovaVersao } from './api';
import { obterConfiguracoesApi } from './cliente';
import { lerCapacidade, lerFormularioRegras } from './formulario';

const CAMINHO = '/configuracoes';
const SEM_PERMISSAO = 'Seu perfil não altera as configurações.';

async function podeEditar() {
  return can(await obterSessao(), 'veiculos:editar');
}

export async function salvarRegrasAcao(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  if (!(await podeEditar())) return { ok: false, mensagem: SEM_PERMISSAO };
  const id = form.get('regra_id');
  if (typeof id !== 'string' || !z.uuid().safeParse(id).success) {
    return { ok: false, mensagem: 'Regra não encontrada. Recarregue a página.' };
  }
  const lido = lerFormularioRegras(form);
  if (!lido.ok) return { ok: false, mensagem: 'Confira os campos marcados.', erros: lido.erros };
  try {
    const regra = await obterConfiguracoesApi('acao').atualizarRegra(id, lido.valor);
    revalidatePath(CAMINHO);
    return { ok: true, mensagem: `Regras salvas (versão ${regra.versao}).` };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, mensagem: error.message };
    throw error;
  }
}

export type ResultadoTanque =
  | { ok: true; capacidadeEfetivaL: number | null; capacidadeVeiculoL: number | null }
  | { ok: false; erro: string };

export async function salvarTanqueAcao(veiculoId: string, valor: string): Promise<ResultadoTanque> {
  if (!(await podeEditar())) return { ok: false, erro: SEM_PERMISSAO };
  if (!z.uuid().safeParse(veiculoId).success) return { ok: false, erro: 'Veículo inválido.' };
  const lido = lerCapacidade(valor);
  if (!lido.ok) return { ok: false, erro: lido.erro };
  try {
    const t = await obterConfiguracoesApi('acao').definirTanqueVeiculo(veiculoId, lido.valor);
    revalidatePath(CAMINHO);
    return {
      ok: true,
      capacidadeEfetivaL: t.capacidadeEfetivaL,
      capacidadeVeiculoL: t.capacidadeVeiculoL,
    };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, erro: error.message };
    throw error;
  }
}

export type ResultadoChecklist =
  | { ok: true; versao: number }
  | { ok: false; erro: string; mensagens: string[]; conflito: boolean };

const corpoSchema = z.object({
  versao_base: z.number().int().min(1),
  fotos: z.array(z.object({ id: z.uuid(), ativo: z.boolean() })).max(50),
  perguntas: z
    .array(
      z.object({
        id: z.uuid().nullable(),
        rotulo: z.string().max(200),
        ativo: z.boolean(),
        abre_chamado: z.boolean(),
        resposta_problema: z.enum(['sim', 'nao']).nullable(),
        categoria_chamado: z.string().max(60).nullable(),
      }),
    )
    .max(300),
});

export async function salvarChecklistAcao(
  modeloId: string,
  corpo: CorpoNovaVersao,
): Promise<ResultadoChecklist> {
  const falha = (erro: string, mensagens: string[] = [], conflito = false): ResultadoChecklist => ({
    ok: false,
    erro,
    mensagens,
    conflito,
  });
  if (!(await podeEditar())) return falha(SEM_PERMISSAO);
  const lido = corpoSchema.safeParse(corpo);
  if (!z.uuid().safeParse(modeloId).success || !lido.success) {
    return falha('Não deu para ler as mudanças. Recarregue a página.');
  }
  try {
    const modelo = await obterConfiguracoesApi('acao').novaVersaoChecklist(modeloId, lido.data);
    revalidatePath(CAMINHO);
    return { ok: true, versao: modelo.versao };
  } catch (error) {
    if (error instanceof ConfiguracoesApiError) {
      return falha(error.message, error.mensagens, error.status === 409);
    }
    if (error instanceof ApiError) return falha(error.message);
    throw error;
  }
}
