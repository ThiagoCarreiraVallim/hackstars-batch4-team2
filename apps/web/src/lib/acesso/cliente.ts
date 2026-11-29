// Monta o cliente da API de acessos com o token certo (mesmo caminho de usuarios/cliente.ts).
import { getLogtoConfig } from '../logto';
import { sessaoSimuladaAtiva } from '../sessao';
import { urlDaApi } from '../usuarios/cliente';
import { AcessosApi } from './api';

type Env = Record<string, string | undefined>;

export function criarAcessosApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): AcessosApi {
  return new AcessosApi(urlDaApi(env), obterToken, http);
}

/** `acao` para Server Actions; `pagina` para Server Components (só leem o cookie). */
export function obterAcessosApi(contexto: 'pagina' | 'acao'): AcessosApi {
  return criarAcessosApi(async () => {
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
