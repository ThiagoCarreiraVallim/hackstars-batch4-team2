'use server';

// Server Actions do checklist do /campo (polling da validação, refazer foto, escolher km).
// A permissão é checada no servidor, em envio.ts.
import { obterSessao } from '../../sessao';
import { obterChecklistApi } from './api';
import { consultarValidacao, escolherKm, refazerFoto, type ResultadoSimples } from './envio';
import type { Validacao } from './validacao';

export async function acaoValidacao(
  checklistId: string,
  posicoes: string[],
): Promise<{ ok: true; validacao: Validacao } | { ok: false }> {
  try {
    const api = obterChecklistApi('acao');
    return { ok: true, validacao: await consultarValidacao(checklistId, posicoes, api) };
  } catch {
    return { ok: false };
  }
}

export async function acaoRefazerFoto(form: FormData): Promise<ResultadoSimples> {
  return refazerFoto(form, { sessao: await obterSessao(), api: obterChecklistApi('acao') });
}

export async function acaoEscolherKm(
  checklistId: string,
  km: number,
  fonte: 'ia' | 'condutor',
): Promise<ResultadoSimples> {
  return escolherKm(checklistId, km, fonte, {
    sessao: await obterSessao(),
    api: obterChecklistApi('acao'),
  });
}
