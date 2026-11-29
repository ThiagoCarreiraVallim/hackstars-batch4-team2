// Filtro global da gestão (empresa, unidade e setor): fica na URL (`?empresa=a,b&filial_id=
// &departamento=`) e num cookie para a próxima visita. A URL vale mais; o cookie só restaura a
// seleção quando a página abre sem nenhuma das chaves (proxy.ts). Sem I/O: roda no servidor,
// no navegador e no proxy.

export const COOKIE_FILTRO_GLOBAL = 'filtro_global';
/** 30 dias. */
export const MAX_AGE_FILTRO_GLOBAL = 60 * 60 * 24 * 30;

/** Chaves da URL, iguais às da API (C3, metas, economia). */
export const CHAVES_FILTRO_GLOBAL = ['empresa', 'filial_id', 'departamento'] as const;

/** Chaves de paginação que voltam ao início quando o filtro muda. */
const CHAVES_PAGINACAO = ['pagina', 'mais'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_EMPRESAS = 20;

export interface FiltroGlobal {
  /** Empresas escolhidas; vazio = todas. */
  empresas: string[];
  filialId?: string;
  departamento?: string;
}

export const FILTRO_GLOBAL_VAZIO: FiltroGlobal = { empresas: [] };

export type Busca = Record<string, string | string[] | undefined>;
type Entrada = Busca | URLSearchParams;

function valores(busca: Entrada, chave: string): string[] {
  if (busca instanceof URLSearchParams) return busca.getAll(chave);
  const v = busca[chave];
  return v === undefined ? [] : Array.isArray(v) ? v : [v];
}

const uuid = (v: string | undefined) => {
  const s = v?.trim();
  return s && UUID.test(s) ? s : undefined;
};

/** Lê e valida o filtro (UUID; o resto é descartado). `empresa` aceita `a,b` ou repetida. */
export function lerFiltroGlobal(busca: Entrada): FiltroGlobal {
  const empresas = valores(busca, 'empresa')
    .flatMap((v) => v.split(','))
    .map((v) => uuid(v))
    .filter((v): v is string => !!v);
  const filtro: FiltroGlobal = { empresas: [...new Set(empresas)].slice(0, MAX_EMPRESAS) };
  const filialId = uuid(valores(busca, 'filial_id')[0]);
  const departamento = uuid(valores(busca, 'departamento')[0]);
  if (filialId) filtro.filialId = filialId;
  if (departamento) filtro.departamento = departamento;
  return filtro;
}

/** A URL traz alguma das chaves do filtro global (mesmo vazia)? */
export function temChaveGlobal(busca: Entrada): boolean {
  return CHAVES_FILTRO_GLOBAL.some((c) => valores(busca, c).length > 0);
}

export function filtroGlobalVazio(f: FiltroGlobal): boolean {
  return !f.empresas.length && !f.filialId && !f.departamento;
}

export function mesmoFiltroGlobal(a: FiltroGlobal, b: FiltroGlobal): boolean {
  return (
    a.empresas.join(',') === b.empresas.join(',') &&
    a.filialId === b.filialId &&
    a.departamento === b.departamento
  );
}

/** Pares chave/valor do filtro na ordem das chaves (sem os vazios). */
export function paresFiltroGlobal(f: FiltroGlobal): [string, string][] {
  const pares: [string, string][] = [];
  if (f.empresas.length) pares.push(['empresa', f.empresas.join(',')]);
  if (f.filialId) pares.push(['filial_id', f.filialId]);
  if (f.departamento) pares.push(['departamento', f.departamento]);
  return pares;
}

/**
 * Query nova: tira as chaves do filtro global (e a paginação, se o filtro mudou) da query
 * atual e põe as de `f`. O resto (período, visão, aba) fica.
 */
export function trocarFiltroGlobal(atual: string, f: FiltroGlobal): string {
  const q = new URLSearchParams(atual);
  const mudou = !mesmoFiltroGlobal(lerFiltroGlobal(q), f);
  for (const c of CHAVES_FILTRO_GLOBAL) q.delete(c);
  if (mudou) for (const c of CHAVES_PAGINACAO) q.delete(c);
  for (const [k, v] of paresFiltroGlobal(f)) q.set(k, v);
  return q.toString();
}

/** href com o filtro global (troca as chaves que o href já tiver). Mantém o `#hash`. */
export function comFiltroGlobal(href: string, f: FiltroGlobal): string {
  const [semHash, hash] = href.split('#', 2) as [string, string | undefined];
  const [caminho, query = ''] = semHash.split('?', 2) as [string, string | undefined];
  const q = trocarFiltroGlobal(query, f);
  return `${caminho}${q ? `?${q}` : ''}${hash !== undefined ? `#${hash}` : ''}`;
}

/** Valor do cookie: a própria query do filtro (vazio = Toda a frota). */
export function valorCookieFiltroGlobal(f: FiltroGlobal): string {
  return new URLSearchParams(paresFiltroGlobal(f)).toString();
}

/** Lê o cookie (aceita o valor já decodificado ou com `%`); lixo vira filtro vazio. */
export function filtroDoCookie(valor: string | undefined | null): FiltroGlobal {
  if (!valor) return { empresas: [] };
  let texto = valor;
  try {
    texto = decodeURIComponent(valor);
  } catch {
    // valor sem codificação válida: lê como está
  }
  return lerFiltroGlobal(new URLSearchParams(texto));
}

/** `document.cookie` para gravar (ou apagar, com filtro vazio) a seleção. */
export function cookieFiltroGlobal(f: FiltroGlobal): string {
  const valor = valorCookieFiltroGlobal(f);
  const idade = valor ? MAX_AGE_FILTRO_GLOBAL : 0;
  return `${COOKIE_FILTRO_GLOBAL}=${encodeURIComponent(valor)}; path=/; max-age=${idade}; samesite=lax`;
}
