// Monta o cliente de economia com o token certo (mesmo caminho de usuarios/cliente.ts).
import { getLogtoConfig } from '../logto';
import { sessaoSimuladaAtiva } from '../sessao';
import { urlDaApi } from '../usuarios/cliente';
import { EconomiaApi } from './api';

type Env = Record<string, string | undefined>;

export function criarEconomiaApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): EconomiaApi {
  return new EconomiaApi(urlDaApi(env), obterToken, http);
}

/** Para Server Components (só leem o cookie do Logto). */
export function obterEconomiaApi(): EconomiaApi {
  return criarEconomiaApi(async () => {
    if (sessaoSimuladaAtiva()) return undefined;
    const config = getLogtoConfig();
    const recurso = process.env.LOGTO_API_RESOURCE;
    if (!recurso) throw new Error('Defina LOGTO_API_RESOURCE em apps/web/.env.local');
    const logto = await import('@logto/next/server-actions');
    return logto.getAccessTokenRSC(config, recurso);
  });
}
