// Monta o cliente do C3 com o token certo (mesmo padrão de lib/usuarios/cliente.ts). Na sessão
// simulada (só dev) não há token: a API precisa estar com AUTH_DISABLED=1.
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

/** Para Server Components (só leem o cookie do Logto). */
export function obterIndicadoresApi(): IndicadoresApi {
  return criarIndicadoresApi(async () => {
    if (sessaoSimuladaAtiva()) return undefined;
    const recurso = process.env.LOGTO_API_RESOURCE;
    if (!recurso) throw new Error('Defina LOGTO_API_RESOURCE em apps/web/.env.local');
    const logto = await import('@logto/next/server-actions');
    return logto.getAccessTokenRSC(getLogtoConfig(), recurso);
  });
}
