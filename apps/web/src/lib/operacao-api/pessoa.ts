// Ficha da pessoa na gestão (cadastro único): GET /pessoas/:id. A API aplica o escopo C4 (fora
// da área = 404) e mascara CPF, CNH e telefones sem `dados_pessoais:ler` (R1). Ver sem máscara
// é um pedido explícito (`?revelar=1`), auditado pela API.
import { ROLE_LABELS } from '@frota/auth';
import { ZodError } from 'zod';
import { ApiError, type FichaPessoa, type OperacaoApi } from './api';

export type CargaFicha =
  | { ok: true; ficha: FichaPessoa }
  | { ok: false; motivo: 'nao_encontrada' | 'proibido' | 'erro'; mensagem: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lê `?revelar=1` (ou `true`). */
export const querRevelar = (q: Record<string, string | string[] | undefined>) =>
  q.revelar === '1' || q.revelar === 'true';

export async function carregarFichaPessoa(
  api: Pick<OperacaoApi, 'fichaPessoa'>,
  id: string,
  revelar: boolean,
): Promise<CargaFicha> {
  if (!UUID.test(id)) {
    return { ok: false, motivo: 'nao_encontrada', mensagem: 'Pessoa não encontrada.' };
  }
  try {
    return { ok: true, ficha: await api.fichaPessoa(id, revelar) };
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 404) {
        return { ok: false, motivo: 'nao_encontrada', mensagem: 'Pessoa não encontrada.' };
      }
      if (e.status === 403) return { ok: false, motivo: 'proibido', mensagem: e.message };
      return { ok: false, motivo: 'erro', mensagem: e.message };
    }
    if (e instanceof ZodError) {
      return { ok: false, motivo: 'erro', mensagem: 'A API respondeu fora do formato esperado.' };
    }
    throw e;
  }
}

export const rotuloPapel = (papel: FichaPessoa['papel']) => ROLE_LABELS[papel];

/** Situação da CNH para o selo: tom e texto curto. */
export function seloCnh(a: FichaPessoa['alertaCnh']): {
  variante: 'ok' | 'atencao' | 'critico' | 'neutro';
  texto: string;
} {
  switch (a.situacao) {
    case 'vencido':
      return { variante: 'critico', texto: 'CNH vencida' };
    case 'vencendo':
      return { variante: 'atencao', texto: a.motivo };
    case 'em_dia':
      return { variante: 'ok', texto: 'CNH válida' };
    default:
      return { variante: 'neutro', texto: 'Validade não informada' };
  }
}
