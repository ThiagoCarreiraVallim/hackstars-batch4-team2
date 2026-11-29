// Proxy do Next 16: ao abrir uma tela de gestão sem o filtro global na URL (favorito, link
// digitado, F5), restaura empresa, unidade e setor do cookie com um redirect. Navegação dentro
// do app não passa por aqui (a URL manda). Não autoriza nada: a página e a API checam o escopo.
import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE_FILTRO_GLOBAL } from './lib/filtro-global/estado';
import { destinoComFiltroRestaurado, ehNavegacaoDeDocumento } from './lib/filtro-global/rotas';

export function proxy(request: NextRequest) {
  if (request.method !== 'GET') return NextResponse.next();
  const destino = destinoComFiltroRestaurado({
    caminho: request.nextUrl.pathname,
    query: request.nextUrl.search.replace(/^\?/, ''),
    cookie: request.cookies.get(COOKIE_FILTRO_GLOBAL)?.value,
    documento: ehNavegacaoDeDocumento(request.headers),
  });
  return destino ? NextResponse.redirect(new URL(destino, request.url)) : NextResponse.next();
}

// Mesmas telas de rotaComFiltroGlobal (lib/filtro-global/rotas.ts).
export const config = {
  matcher: [
    '/painel',
    '/painel/economia',
    '/gastos/:indicador',
    '/bloqueios',
    '/metas',
    '/filiais-nota',
    '/diretoria',
    '/diretoria/ranking',
    '/veiculos',
    '/chamados',
    '/relatorios',
    '/conciliacao',
    '/fechamento',
    '/antes-depois',
  ],
};
