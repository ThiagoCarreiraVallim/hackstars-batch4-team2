// Cliente dos resumos no WhatsApp com o access token do Logto (página ou Server Action). A
// sessão simulada não tem usuário no banco: não há resumos para ela.
import { getLogtoConfig } from '../logto';
import { urlDaApi } from '../usuarios/cliente';
import { ResumosWhatsappApi } from './api';

type Contexto = 'pagina' | 'acao';
type Env = Record<string, string | undefined>;

export function resumosDaSessao(contexto: Contexto, env: Env = process.env): ResumosWhatsappApi {
  return new ResumosWhatsappApi(urlDaApi(env), async () => {
    const recurso = env.LOGTO_API_RESOURCE;
    if (!recurso) throw new Error('Defina LOGTO_API_RESOURCE em apps/web/.env.local');
    const logto = await import('@logto/next/server-actions');
    return contexto === 'acao'
      ? logto.getAccessToken(getLogtoConfig(), recurso)
      : logto.getAccessTokenRSC(getLogtoConfig(), recurso);
  });
}
