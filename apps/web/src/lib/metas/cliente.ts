// Cliente da API de indicadores com o token certo (mesma regra de lib/usuarios/cliente.ts):
// Logto de verdade usa o access token do recurso da API; a sessão simulada (só dev) não manda
// token e a API precisa estar com AUTH_DISABLED=1.
import { getLogtoConfig } from '../logto';
import { sessaoSimuladaAtiva } from '../sessao';
import { urlDaApi } from '../usuarios/cliente';
import { IndicadoresApi } from './api';

type Env = Record<string, string | undefined>;

export function criarIndicadoresApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): IndicadoresApi {
  return new IndicadoresApi(urlDaApi(env), obterToken, http);
}

/** `acao` para Server Actions; `pagina` para Server Components (só leem o cookie). */
export function obterIndicadoresApi(contexto: 'pagina' | 'acao'): IndicadoresApi {
  return criarIndicadoresApi(async () => {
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
