// Monta o cliente da API de veículos com o token certo (mesmo caminho de usuarios/cliente.ts).
import { getLogtoConfig } from '../logto';
import { sessaoSimuladaAtiva } from '../sessao';
import { urlDaApi } from '../usuarios/cliente';
import { VeiculosApi } from './api';

type Env = Record<string, string | undefined>;

export function criarVeiculosApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): VeiculosApi {
  return new VeiculosApi(urlDaApi(env), obterToken, http);
}

/** `acao` para Server Actions e Route Handlers; `pagina` para Server Components. */
export function obterVeiculosApi(contexto: 'pagina' | 'acao'): VeiculosApi {
  return criarVeiculosApi(async () => {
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
