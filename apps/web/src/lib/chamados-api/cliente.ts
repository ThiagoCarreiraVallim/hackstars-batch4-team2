// Monta o cliente da API de chamados com o mesmo token do cliente de usuários: access token do
// recurso da API no Logto; na sessão simulada (só dev) não há token e a API roda com
// AUTH_DISABLED=1.
import { getLogtoConfig } from '../logto';
import { sessaoSimuladaAtiva } from '../sessao';
import { urlDaApi } from '../usuarios/cliente';
import { ChamadosApi } from './api';

type Env = Record<string, string | undefined>;

export function criarChamadosApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): ChamadosApi {
  return new ChamadosApi(urlDaApi(env), obterToken, http);
}

/**
 * `acao` vale para Server Actions e Route Handlers (podem renovar o cookie do Logto);
 * `pagina` vale para Server Components, que só leem o cookie.
 */
export function obterChamadosApi(contexto: 'pagina' | 'acao'): ChamadosApi {
  return criarChamadosApi(async () => {
    if (sessaoSimuladaAtiva()) return undefined;
    const config = getLogtoConfig();
    const recurso = process.env.LOGTO_API_RESOURCE;
    if (!recurso) throw new Error('Defina LOGTO_API_RESOURCE em apps/web/.env.local');
    const logto = await import('@logto/next/server-actions');
    return contexto === 'acao'
      ? logto.getAccessToken(config, recurso)
      : logto.getAccessTokenRSC(config, recurso);
  });
}
