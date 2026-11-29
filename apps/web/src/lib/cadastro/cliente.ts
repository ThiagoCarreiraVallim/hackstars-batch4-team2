// Monta o cliente da API do cadastro com o token certo (mesmo caminho de acesso/cliente.ts).
import { getLogtoConfig } from '../logto';
import { sessaoSimuladaAtiva } from '../sessao';
import { urlDaApi } from '../usuarios/cliente';
import { CadastroApi } from './api';

type Env = Record<string, string | undefined>;

export function criarCadastroApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): CadastroApi {
  return new CadastroApi(urlDaApi(env), obterToken, http);
}

/** `acao` para Server Actions e Route Handlers; `pagina` para Server Components. */
export function obterCadastroApi(contexto: 'pagina' | 'acao'): CadastroApi {
  return criarCadastroApi(async () => {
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
