// "Baixar modelo" (GET /importacao/modelo/[fonte]): confere a permissão no servidor e repassa
// o arquivo sintético que a API gera. O route.ts só chama esta função.
import type { Sessao } from '../sessao';
import { ApiError, FONTES_PLANILHA, type FontePlanilha, type ImportacaoApi } from './api';
import { SEM_PERMISSAO_IMPORTAR, podeImportar } from './formulario';

/** Content-Disposition seguro: ASCII no `filename` e o nome original no `filename*`. */
export function disposicaoAnexo(nome: string): string {
  const ascii = nome.normalize('NFD').replace(/[^\w.-]+/g, '_') || 'modelo';
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nome)}`;
}

export async function responderModelo(
  fonte: string,
  sessao: Sessao | null,
  criarApi: () => ImportacaoApi,
): Promise<Response> {
  if (!sessao) return Response.json({ erro: 'Entre para continuar.' }, { status: 401 });
  if (!podeImportar(sessao))
    return Response.json({ erro: SEM_PERMISSAO_IMPORTAR }, { status: 403 });
  if (!(FONTES_PLANILHA as readonly string[]).includes(fonte))
    return Response.json({ erro: 'Modelo não encontrado.' }, { status: 404 });
  try {
    const arquivo = await criarApi().modelo(fonte as FontePlanilha);
    return new Response(arquivo.conteudo as BodyInit, {
      headers: {
        'content-type': arquivo.tipo,
        'content-disposition': disposicaoAnexo(arquivo.nomeArquivo),
        'cache-control': 'no-store',
      },
    });
  } catch (e) {
    if (e instanceof ApiError) return Response.json({ erro: e.message }, { status: e.status });
    console.error('[importacao/modelo]', e instanceof Error ? e.message : e);
    return Response.json({ erro: 'Não foi possível gerar o modelo.' }, { status: 500 });
  }
}
