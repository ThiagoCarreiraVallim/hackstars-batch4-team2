// Peças com token da visão personalizada (mesma regra de lib/metas/cliente.ts): Logto de
// verdade usa o access token do recurso da API; a sessão simulada não manda token.
import type { Role } from '@frota/auth';
import { criarIndicadoresApi } from '../indicadores/cliente';
import type { IndicadoresApi } from '../indicadores/api';
import { getLogtoConfig } from '../logto';
import type { Sessao } from '../sessao';
import { urlDaApi } from '../usuarios/cliente';
import { VisoesSalvasApi, VisoesSalvasMemoria, type RepositorioVisoes } from './visoes-salvas';

type Contexto = 'pagina' | 'acao';

/** Só gestão de frota e diretoria usam a visão personalizada (a API confere de novo). */
export const PAPEIS_VISAO: readonly Role[] = ['gestao_frota', 'diretoria'];

export function podeUsarVisao(sessao: Pick<Sessao, 'papeis'> | null): boolean {
  return !!sessao?.papeis.some((p) => PAPEIS_VISAO.includes(p));
}

function token(sessao: Pick<Sessao, 'simulada'>, contexto: Contexto) {
  return async () => {
    if (sessao.simulada) return undefined;
    const recurso = process.env.LOGTO_API_RESOURCE;
    if (!recurso) throw new Error('Defina LOGTO_API_RESOURCE em apps/web/.env.local');
    const logto = await import('@logto/next/server-actions');
    return contexto === 'acao'
      ? logto.getAccessToken(getLogtoConfig(), recurso)
      : logto.getAccessTokenRSC(getLogtoConfig(), recurso);
  };
}

export function indicadoresDaSessao(
  sessao: Pick<Sessao, 'simulada'>,
  contexto: Contexto,
): IndicadoresApi {
  return criarIndicadoresApi(token(sessao, contexto));
}

/** Na sessão simulada não há usuário no banco: as visões ficam em memória, por papel. */
export function visoesDaSessao(
  sessao: Pick<Sessao, 'simulada' | 'papeis'>,
  contexto: Contexto,
): RepositorioVisoes {
  if (sessao.simulada) return new VisoesSalvasMemoria(`simulada:${sessao.papeis.join(',')}`);
  return new VisoesSalvasApi(urlDaApi(), token(sessao, contexto));
}
