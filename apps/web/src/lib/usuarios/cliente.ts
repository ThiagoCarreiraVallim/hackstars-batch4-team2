// Monta o cliente da API de usuários com o token certo. Com Logto de verdade, usa o access
// token do recurso da API. Na sessão simulada (só dev) não há token: a API precisa estar com
// AUTH_DISABLED=1.
import { getLogtoConfig } from '../logto';
import { sessaoSimuladaAtiva } from '../sessao';
import { UsuariosApi } from './api';

type Env = Record<string, string | undefined>;

export function urlDaApi(env: Env = process.env): string {
  return (env.API_URL || 'http://localhost:3333').replace(/\/+$/, '');
}

export function criarUsuariosApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): UsuariosApi {
  return new UsuariosApi(urlDaApi(env), obterToken, http);
}

/**
 * `acao` vale para Server Actions e Route Handlers (podem renovar o cookie do Logto);
 * `pagina` vale para Server Components, que só leem o cookie.
 */
export function obterUsuariosApi(contexto: 'pagina' | 'acao'): UsuariosApi {
  return criarUsuariosApi(async () => {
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
