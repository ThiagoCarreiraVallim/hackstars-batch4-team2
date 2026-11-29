// Download de evidência de chamado pelo web: confere a sessão, busca o arquivo na API com o
// token no servidor e devolve os bytes. O route handler só chama `responderArquivoEvidencia`.
import { can, type AuthUser } from '@frota/auth';
import { ApiError, type ChamadosApi } from './api';

/** Tipos que o navegador pode abrir na aba. O resto desce como anexo genérico. */
const ABRE_NO_NAVEGADOR =
  /^(image\/(png|jpeg|webp|gif|heic|heif)|video\/(mp4|quicktime|webm)|application\/pdf)$/;

function texto(status: number, mensagem: string): Response {
  return new Response(mensagem, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export async function responderArquivoEvidencia(
  sessao: AuthUser | null,
  api: Pick<ChamadosApi, 'arquivoEvidencia'>,
  id: string,
  evidenciaId: string,
): Promise<Response> {
  if (!can(sessao, 'chamados:gerir')) return texto(403, 'Seu perfil não atende chamados.');
  try {
    const arquivo = await api.arquivoEvidencia(id, evidenciaId);
    const tipo = arquivo.contentType.split(';')[0]!.trim().toLowerCase();
    const seguro = ABRE_NO_NAVEGADOR.test(tipo);
    const nome = /filename="?([^";]+)"?/i.exec(arquivo.contentDisposition ?? '')?.[1];
    const disposicao = `${seguro ? 'inline' : 'attachment'}${nome ? `; filename="${nome}"` : ''}`;
    return new Response(arquivo.bytes, {
      status: 200,
      headers: {
        'content-type': seguro ? tipo : 'application/octet-stream',
        'content-disposition': disposicao,
        'content-length': String(arquivo.bytes.byteLength),
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 404) return texto(404, 'Evidência não encontrada.');
      if (error.status === 401 || error.status === 403) return texto(403, error.message);
      return texto(502, error.message);
    }
    throw error;
  }
}
