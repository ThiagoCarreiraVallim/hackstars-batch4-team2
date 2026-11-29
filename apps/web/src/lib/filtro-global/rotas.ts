// Telas de gestão que leem o filtro global e a regra de restaurar a seleção do cookie ao abrir
// uma delas sem o filtro na URL (usada no proxy.ts). Sem I/O.
import {
  filtroDoCookie,
  filtroGlobalVazio,
  lerFiltroGlobal,
  temChaveGlobal,
  trocarFiltroGlobal,
} from './estado';

const ROTAS = new Set([
  '/painel',
  '/painel/economia',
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
]);

/** A tela filtra por empresa, unidade e setor do topo? (`/gastos/<indicador>` também.) */
export function rotaComFiltroGlobal(caminho: string): boolean {
  const c = caminho.replace(/\/+$/, '') || '/';
  return ROTAS.has(c) || /^\/gastos\/[^/]+$/.test(c);
}

/**
 * Pedido de página inteira (link digitado, favorito, F5), e não navegação do app (RSC) nem
 * prefetch. Só nesse caso o cookie restaura o filtro: dentro do app, a URL manda (o "Limpar"
 * e o chip "Todos" tiram as chaves de propósito).
 */
export function ehNavegacaoDeDocumento(headers: Pick<Headers, 'get' | 'has'>): boolean {
  if (headers.has('rsc') || headers.has('next-router-prefetch')) return false;
  const destino = headers.get('sec-fetch-dest');
  return destino === null || destino === 'document';
}

export interface PedidoTela {
  caminho: string;
  /** Query sem o `?`. */
  query: string;
  cookie?: string | null;
  documento: boolean;
}

/** Para onde redirecionar com o filtro do cookie; `null` = segue como está. */
export function destinoComFiltroRestaurado(p: PedidoTela): string | null {
  if (!p.documento || !rotaComFiltroGlobal(p.caminho)) return null;
  if (temChaveGlobal(new URLSearchParams(p.query))) return null;
  const filtro = filtroDoCookie(p.cookie);
  if (filtroGlobalVazio(filtro)) return null;
  return `${p.caminho}?${trocarFiltroGlobal(p.query, filtro)}`;
}

/** O que gravar no cookie depois de uma navegação no app: o filtro da URL, numa tela que filtra. */
export function filtroParaSincronizar(caminho: string, query: string) {
  return rotaComFiltroGlobal(caminho) ? lerFiltroGlobal(new URLSearchParams(query)) : null;
}
