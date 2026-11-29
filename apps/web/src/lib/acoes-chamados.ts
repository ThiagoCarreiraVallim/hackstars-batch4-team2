'use server';
// Server Actions do kanban de chamados (F08, C5). A permissão é conferida aqui, no servidor;
// a API confere de novo pelo escopo do token. O cartão mostra o resultado num toast.
import { can } from '@frota/auth';
import { RESPONSAVEIS_CHAMADO } from '@frota/domain';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { ApiError, type AlteracaoChamado } from './chamados-api/api';
import { obterChamadosApi } from './chamados-api/cliente';
import { podeReabrirChamado } from './chamados-api/kanban';
import { obterSessao } from './sessao';

export type ResultadoAcaoChamado = { ok: true } | { ok: false; erro: string };

const idSchema = z.string().trim().min(1).max(64);
const responsavelSchema = z.enum(RESPONSAVEIS_CHAMADO);

/** `montar` devolve o corpo do PATCH ou a mensagem de erro da validação. */
async function alterar(
  id: unknown,
  montar: () => AlteracaoChamado | string,
  exigirReabrir = false,
): Promise<ResultadoAcaoChamado> {
  const sessao = await obterSessao();
  if (!can(sessao, 'chamados:gerir')) return { ok: false, erro: 'Seu perfil não atende chamados.' };
  if (exigirReabrir && !podeReabrirChamado(sessao)) {
    return { ok: false, erro: 'Só a gestão de frota reabre chamados.' };
  }
  const lido = idSchema.safeParse(id);
  if (!lido.success) return { ok: false, erro: 'Chamado inválido.' };
  const dados = montar();
  if (typeof dados === 'string') return { ok: false, erro: dados };
  try {
    await obterChamadosApi('acao').atualizar(lido.data, dados);
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, erro: error.message };
    throw error;
  }
  revalidatePath('/chamados');
  return { ok: true };
}

function comResponsavel(responsavel: unknown, erro: string, dados: AlteracaoChamado = {}) {
  return (): AlteracaoChamado | string => {
    const r = responsavelSchema.safeParse(responsavel);
    return r.success ? { ...dados, responsavel: r.data } : erro;
  };
}

export async function tratarChamado(
  id: string,
  responsavel: string,
): Promise<ResultadoAcaoChamado> {
  return alterar(
    id,
    comResponsavel(responsavel, 'Escolha o responsável antes de tratar.', {
      status: 'em_tratamento',
    }),
  );
}

export async function resolverChamado(id: string): Promise<ResultadoAcaoChamado> {
  return alterar(id, () => ({ status: 'resolvido' }));
}

export async function trocarResponsavel(
  id: string,
  responsavel: string,
): Promise<ResultadoAcaoChamado> {
  return alterar(id, comResponsavel(responsavel, 'Escolha um responsável da lista.'));
}

export async function reabrirChamado(id: string): Promise<ResultadoAcaoChamado> {
  return alterar(id, () => ({ status: 'em_tratamento' }), true);
}
