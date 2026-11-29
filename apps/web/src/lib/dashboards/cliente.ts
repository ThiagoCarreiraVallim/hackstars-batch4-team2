// Monta o cliente dos dashboards com o access token do recurso da API no Logto (como o do
// assistente). Na sessão simulada (só dev) não há token e a API roda com AUTH_DISABLED=1.
import { podeUsarDashboards } from '@frota/domain';
import { getLogtoConfig } from '../logto';
import type { Sessao } from '../sessao';
import { sessaoSimuladaAtiva } from '../sessao';
import { urlDaApi } from '../usuarios/cliente';
import { DashboardsApi } from './api';

type Env = Record<string, string | undefined>;

export const MSG_SEM_PERFIL = 'Seu perfil não usa dashboards.';

/** Mesmos papéis do assistente; a API confere de novo. */
export function podeVerDashboards(sessao: Pick<Sessao, 'papeis'> | null): boolean {
  return !!sessao && podeUsarDashboards(sessao.papeis);
}

export function criarDashboardsApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): DashboardsApi {
  return new DashboardsApi(urlDaApi(env), obterToken, http);
}

/** `acao` para Server Actions (podem renovar o cookie); `pagina` para Server Components. */
export function obterDashboardsApi(contexto: 'pagina' | 'acao'): DashboardsApi {
  return criarDashboardsApi(async () => {
    if (sessaoSimuladaAtiva()) return undefined;
    const recurso = process.env.LOGTO_API_RESOURCE;
    if (!recurso) throw new Error('Defina LOGTO_API_RESOURCE em apps/web/.env.local');
    const logto = await import('@logto/next/server-actions');
    return contexto === 'acao'
      ? logto.getAccessToken(getLogtoConfig(), recurso)
      : logto.getAccessTokenRSC(getLogtoConfig(), recurso);
  });
}
