// Monta o cliente da API de empréstimos com o token certo (mesmo caminho de
// departamentos/cliente.ts). Na sessão simulada não há token: a API precisa de AUTH_DISABLED=1.
import { getLogtoConfig } from '../logto';
import { sessaoSimuladaAtiva } from '../sessao';
import { urlDaApi } from '../usuarios/cliente';
import { EmprestimosApi } from './api';

type Env = Record<string, string | undefined>;

export function criarEmprestimosApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): EmprestimosApi {
  return new EmprestimosApi(urlDaApi(env), obterToken, http);
}

/** `acao` para Server Actions e Route Handlers; `pagina` para Server Components. */
export function obterEmprestimosApi(contexto: 'pagina' | 'acao'): EmprestimosApi {
  return criarEmprestimosApi(async () => {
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
