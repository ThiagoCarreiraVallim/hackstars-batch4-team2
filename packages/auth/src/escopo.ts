// C4: restrição por dado (filial e setor). Regra pura, sem I/O: a API e o web aplicam no
// servidor. O acesso por funcionalidade continua com os escopos de rbac.ts.

/** O que a sessão pode ver. `undefined` = sem restrição; `[]` = não vê nada (fail-closed). */
export interface Escopo {
  empresaIds?: string[];
  filialIds?: string[];
  departamentoIds?: string[];
}

export interface DadosDoUsuario {
  papeis: readonly string[];
  filialId: string | null;
  /** Setores que o gestor de filial acompanha (`usuario_departamentos`). */
  departamentoIds: readonly string[];
}

/** Papéis que veem a frota inteira (o que cada um acessa já vem de ROLE_SCOPES). */
export const PAPEIS_SEM_RESTRICAO = [
  'gestao_frota',
  'diretoria',
  'financeiro',
  'admin_ti',
  'prestador',
] as const;

/**
 * Escopo de dados de uma pessoa. Com vários papéis vale o de maior alcance: sem restrição,
 * depois gestor de filial (filial + setores), depois condutor (filial). Gestor sem setores vê a
 * filial inteira; sem filial (ou sem papel conhecido) não vê nada.
 */
export function escopoDoUsuario({ papeis, filialId, departamentoIds }: DadosDoUsuario): Escopo {
  if (papeis.some((p) => (PAPEIS_SEM_RESTRICAO as readonly string[]).includes(p))) return {};
  const filialIds = filialId ? [filialId] : [];
  if (papeis.includes('gestor_filial')) {
    return {
      filialIds,
      departamentoIds: departamentoIds.length ? [...departamentoIds] : undefined,
    };
  }
  return { filialIds };
}

export interface FiltroPedido {
  empresaId?: string | null;
  filialId?: string | null;
  departamentoId?: string | null;
}

export interface Restricao {
  empresaIds?: string[];
  filialIds?: string[];
  departamentoIds?: string[];
  /**
   * Com `departamentoIds`, inclui também o que não tem departamento (veículo ou pessoa da
   * filial sem setor continua visível para o gestor). Filtro explícito por setor desliga.
   */
  incluirSemDepartamento: boolean;
  /** Filtro fora do escopo: a rota devolve lista vazia (sem 403, para não revelar existência). */
  vazio: boolean;
}

function intersecao(pedido: string | null | undefined, permitidos: string[] | undefined) {
  if (!pedido) return { ids: permitidos, vazio: permitidos?.length === 0 };
  if (permitidos && !permitidos.includes(pedido)) return { ids: [], vazio: true };
  return { ids: [pedido], vazio: false };
}

/** Interseção do filtro pedido (query) com o escopo da sessão. */
export function restringir(filtro: FiltroPedido, escopo: Escopo): Restricao {
  const empresa = intersecao(filtro.empresaId, escopo.empresaIds);
  const filial = intersecao(filtro.filialId, escopo.filialIds);
  const departamento = intersecao(filtro.departamentoId, escopo.departamentoIds);
  const restricao: Restricao = {
    incluirSemDepartamento: !filtro.departamentoId && escopo.departamentoIds !== undefined,
    vazio: empresa.vazio || filial.vazio || departamento.vazio,
  };
  if (empresa.ids) restricao.empresaIds = empresa.ids;
  if (filial.ids) restricao.filialIds = filial.ids;
  if (departamento.ids) restricao.departamentoIds = departamento.ids;
  return restricao;
}

export interface ItemComArea {
  empresaId?: string | null;
  filialId?: string | null;
  departamentoId?: string | null;
}

/**
 * O item (veículo, pessoa...) está na área da sessão? Sem departamento continua visível para
 * o gestor da filial. Serve ao detalhe (fora → 404) e ao filtro de listas em memória.
 */
export function dentroDoEscopo(item: ItemComArea, escopo: Escopo): boolean {
  const { empresaIds, filialIds, departamentoIds } = escopo;
  if (empresaIds && !(item.empresaId && empresaIds.includes(item.empresaId))) return false;
  if (filialIds && !(item.filialId && filialIds.includes(item.filialId))) return false;
  if (departamentoIds && item.departamentoId && !departamentoIds.includes(item.departamentoId)) {
    return false;
  }
  return true;
}

/** O item passa na restrição já resolvida (mesma regra do SQL; serve a listas em memória). */
export function dentroDaRestricao(item: ItemComArea, r: Restricao): boolean {
  if (r.vazio) return false;
  if (r.departamentoIds && !item.departamentoId && !r.incluirSemDepartamento) return false;
  return dentroDoEscopo(item, r);
}

/** Sem nenhuma restrição (gestão de frota, diretoria, token de serviço). */
export function semRestricao(escopo: Escopo): boolean {
  return !escopo.empresaIds && !escopo.filialIds && !escopo.departamentoIds;
}
