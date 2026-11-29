// Monta o cliente da API de configurações com o token certo (mesmo caminho de
// usuarios/cliente.ts). Na sessão simulada não há token: a API precisa de AUTH_DISABLED=1.
import { getLogtoConfig } from '../logto';
import { sessaoSimuladaAtiva } from '../sessao';
import { urlDaApi } from '../usuarios/cliente';
import { ConfiguracoesApi } from './api';

type Env = Record<string, string | undefined>;

export function criarConfiguracoesApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): ConfiguracoesApi {
  return new ConfiguracoesApi(urlDaApi(env), obterToken, http);
}

/** `acao` para Server Actions; `pagina` para Server Components (só leem o cookie). */
export function obterConfiguracoesApi(contexto: 'pagina' | 'acao'): ConfiguracoesApi {
  return criarConfiguracoesApi(async () => {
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
