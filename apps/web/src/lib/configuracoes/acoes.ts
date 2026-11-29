'use server';
// Server Actions de /configuracoes (#91). A permissão é conferida aqui, no servidor; a API
// confere de novo pelo escopo do token e grava a auditoria.
import { can } from '@frota/auth';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { EstadoForm } from '../estado-form';
import { ApiError } from '../metas/api';
import { obterIndicadoresApi } from '../metas/cliente';
import { obterSessao } from '../sessao';
import {
  modeloChecklistSchema,
  regraSchema,
  subunidadeSchema,
  tanqueSchema,
  tanqueVeiculoSchema,
  TIPO_SUBUNIDADE_ROTULOS,
  type CorpoNovaVersao,
} from './api';
import { lerCapacidade, lerRegras, lerSubunidade, lerTanques, type Campos } from './formulario';

const SEM_PERMISSAO: EstadoForm = {
  ok: false,
  mensagem: 'Seu perfil não altera as configurações.',
};
const CONFIRA = 'Confira os campos marcados.';

const campos = (form: FormData): Campos =>
  Object.fromEntries(
    [...form.entries()].filter((e): e is [string, string] => typeof e[1] === 'string'),
  );

async function podeEditar() {
  return can(await obterSessao(), 'veiculos:editar');
}

function falha(e: unknown): EstadoForm {
  if (e instanceof ApiError) return { ok: false, mensagem: e.message };
  throw e;
}

/** Edita a regra geral (sobe a versão) ou cria a primeira, se ainda não houver. */
export async function acaoSalvarRegras(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  if (!(await podeEditar())) return SEM_PERMISSAO;
  const c = campos(form);
  const lido = lerRegras(c);
  if (!lido.ok) return { ok: false, mensagem: CONFIRA, erros: lido.erros };
  const api = obterIndicadoresApi('acao');
  let versao: number;
  try {
    const id = c.id?.trim();
    const regra = id
      ? await api.patch(`/regras-abastecimento/${encodeURIComponent(id)}`, lido.valor, regraSchema)
      : await api.post('/regras-abastecimento', { escopo: 'geral', ...lido.valor }, regraSchema);
    versao = regra.versao;
  } catch (e) {
    return falha(e);
  }
  revalidatePath('/configuracoes');
  return { ok: true, mensagem: `Regras salvas (versão ${versao}). Valem a partir de agora.` };
}

/** Grava só os tanques cuja capacidade mudou. */
export async function acaoSalvarTanques(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  if (!(await podeEditar())) return SEM_PERMISSAO;
  const c = campos(form);
  const ids = Object.keys(c)
    .filter((k) => k.startsWith('tanque:'))
    .map((k) => k.slice('tanque:'.length));
  const api = obterIndicadoresApi('acao');
  try {
    const atuais = (await api.get('/tanques-modelo', z.array(tanqueSchema))).filter((t) =>
      ids.includes(t.id),
    );
    const lido = lerTanques(c, atuais);
    if (!lido.ok) return { ok: false, mensagem: CONFIRA, erros: lido.erros };
    if (lido.valor.length === 0) return { ok: true, mensagem: 'Nenhuma capacidade mudou.' };
    for (const { id, capacidade_l } of lido.valor) {
      await api.patch(`/tanques-modelo/${encodeURIComponent(id)}`, { capacidade_l }, tanqueSchema);
    }
    revalidatePath('/configuracoes');
    const n = lido.valor.length;
    return { ok: true, mensagem: `${n} ${n === 1 ? 'tanque atualizado' : 'tanques atualizados'}.` };
  } catch (e) {
    return falha(e);
  }
}

export async function acaoCadastrarSubunidade(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  if (!(await podeEditar())) return SEM_PERMISSAO;
  const lido = lerSubunidade(campos(form));
  if (!lido.ok) return { ok: false, mensagem: CONFIRA, erros: lido.erros };
  let nome: string;
  try {
    nome = (await obterIndicadoresApi('acao').post('/subunidades', lido.valor, subunidadeSchema))
      .nome;
  } catch (e) {
    return falha(e);
  }
  revalidatePath('/configuracoes');
  const tipo = TIPO_SUBUNIDADE_ROTULOS[lido.valor.tipo].rotulo;
  return { ok: true, mensagem: `${tipo} ${lido.valor.codigo} · ${nome} cadastrado.` };
}

// --- F14 (#47): tanque por veículo e checklist versionado ----------------------------------

export type ResultadoTanque =
  | { ok: true; capacidadeEfetivaL: number | null; capacidadeVeiculoL: number | null }
  | { ok: false; erro: string };

/** Capacidade do tanque deste veículo; vazio = volta a usar a do modelo. */
export async function acaoSalvarTanqueVeiculo(
  veiculoId: string,
  valor: string,
): Promise<ResultadoTanque> {
  if (!(await podeEditar())) return { ok: false, erro: SEM_PERMISSAO.mensagem! };
  if (!z.uuid().safeParse(veiculoId).success) return { ok: false, erro: 'Veículo inválido.' };
  const lido = lerCapacidade(valor);
  if (!lido.ok) return { ok: false, erro: lido.erro };
  let t;
  try {
    t = await obterIndicadoresApi('acao').put(
      `/regras-abastecimento/tanques-veiculos/${encodeURIComponent(veiculoId)}`,
      { capacidade_tanque_l: lido.valor },
      tanqueVeiculoSchema,
    );
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, erro: e.message };
    throw e;
  }
  revalidatePath('/configuracoes');
  return {
    ok: true,
    capacidadeEfetivaL: t.capacidadeEfetivaL,
    capacidadeVeiculoL: t.capacidadeVeiculoL,
  };
}

export type ResultadoChecklist =
  | { ok: true; versao: number }
  | { ok: false; erro: string; mensagens: string[]; conflito: boolean };

const corpoChecklistSchema = z.object({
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

/** Grava a versão N+1 do checklist (a API valida de novo e audita). 409 = outra pessoa gravou. */
export async function acaoSalvarChecklist(
  modeloId: string,
  corpo: CorpoNovaVersao,
): Promise<ResultadoChecklist> {
  const falhaChecklist = (erro: string, conflito = false): ResultadoChecklist => ({
    ok: false,
    erro,
    mensagens: [erro],
    conflito,
  });
  if (!(await podeEditar())) return falhaChecklist(SEM_PERMISSAO.mensagem!);
  const lido = corpoChecklistSchema.safeParse(corpo);
  if (!z.uuid().safeParse(modeloId).success || !lido.success) {
    return falhaChecklist('Não deu para ler as mudanças. Recarregue a página.');
  }
  let versao: number;
  try {
    versao = (
      await obterIndicadoresApi('acao').post(
        `/checklist-modelos/${encodeURIComponent(modeloId)}/versoes`,
        lido.data,
        modeloChecklistSchema,
      )
    ).versao;
  } catch (e) {
    if (e instanceof ApiError) return falhaChecklist(e.message, e.status === 409);
    throw e;
  }
  revalidatePath('/configuracoes');
  return { ok: true, versao };
}
