// Monta o cliente da API de importações com o token certo (mesmo caminho de
// usuarios/cliente.ts). Sessão simulada (só dev): sem token, a API precisa de AUTH_DISABLED=1.
import { getLogtoConfig } from '../logto';
import { sessaoSimuladaAtiva } from '../sessao';
import { urlDaApi } from '../usuarios/cliente';
import { ImportacaoApi } from './api';

type Env = Record<string, string | undefined>;

export function criarImportacaoApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): ImportacaoApi {
  return new ImportacaoApi(urlDaApi(env), obterToken, http);
}

/** `acao` para Server Actions e Route Handlers; `pagina` para Server Components. */
export function obterImportacaoApi(contexto: 'pagina' | 'acao'): ImportacaoApi {
  return criarImportacaoApi(async () => {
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
