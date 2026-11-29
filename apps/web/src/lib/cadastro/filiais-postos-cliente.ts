// Monta o cliente das abas Filiais e Postos e preços com o token certo (como acesso/cliente.ts).
import { getLogtoConfig } from '../logto';
import { sessaoSimuladaAtiva } from '../sessao';
import { urlDaApi } from '../usuarios/cliente';
import { FiliaisPostosApi } from './filiais-postos-api';

type Env = Record<string, string | undefined>;

export function criarFiliaisPostosApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): FiliaisPostosApi {
  return new FiliaisPostosApi(urlDaApi(env), obterToken, http);
}

/** `acao` para Server Actions; `pagina` para Server Components (só leem o cookie). */
export function obterFiliaisPostosApi(contexto: 'pagina' | 'acao'): FiliaisPostosApi {
  return criarFiliaisPostosApi(async () => {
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
