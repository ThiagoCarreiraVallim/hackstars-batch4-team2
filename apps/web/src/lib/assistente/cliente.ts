// Monta o cliente da API do assistente com o access token do recurso da API no Logto. Na
// sessão simulada (só dev) não há token e a API roda com AUTH_DISABLED=1.
import { getLogtoConfig } from '../logto';
import { sessaoSimuladaAtiva } from '../sessao';
import { urlDaApi } from '../usuarios/cliente';
import { AssistenteApi } from './api';

type Env = Record<string, string | undefined>;

export function criarAssistenteApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): AssistenteApi {
  return new AssistenteApi(urlDaApi(env), obterToken, http);
}

/**
 * `acao` vale para Route Handlers (podem renovar o cookie do Logto); `pagina` vale para Server
 * Components, que só leem o cookie.
 */
export function obterAssistenteApi(contexto: 'pagina' | 'acao'): AssistenteApi {
  return criarAssistenteApi(async () => {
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
