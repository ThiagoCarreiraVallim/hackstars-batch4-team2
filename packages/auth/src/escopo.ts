// Restrição de dados por papel (contrato C4). Regra pura: sem I/O e sem framework.
// `undefined` em uma lista = sem restrição naquela dimensão; lista vazia = não vê nada.
import type { Role } from './rbac';

export interface Escopo {
  empresaIds?: string[];
  filialIds?: string[];
  departamentoIds?: string[];
}

export interface EntradaEscopo {
  papeis: readonly (Role | string)[];
  filialId?: string | null;
  departamentoIds?: readonly string[];
}

/** Papéis cujo acesso já é limitado pelos escopos de `rbac.ts`, sem filtro por dado. */
const PAPEIS_SEM_RESTRICAO: readonly string[] = [
  'gestao_frota',
  'diretoria',
  'financeiro',
  'admin_ti',
  'prestador',
];

export function escopoDoUsuario(entrada: EntradaEscopo): Escopo {
  const { papeis, filialId } = entrada;
  const departamentoIds = entrada.departamentoIds ?? [];
  if (papeis.some((p) => PAPEIS_SEM_RESTRICAO.includes(p))) return {};
  const filialIds = filialId ? [filialId] : [];
  if (papeis.includes('gestor_filial')) {
    return {
      filialIds,
      departamentoIds: departamentoIds.length ? [...departamentoIds] : undefined,
    };
  }
  if (papeis.includes('condutor')) return { filialIds };
  // papel desconhecido ou ausente: não vê nada (fail-closed)
  return { filialIds: [] };
}

export interface FiltroEscopo {
  empresaId?: string;
  filialId?: string;
  departamentoId?: string;
}

export interface FiltroRestrito {
  empresaIds?: string[];
  filialIds?: string[];
  departamentoIds?: string[];
  /** Registro sem departamento continua visível (regra do protótipo). */
  incluirSemDepartamento?: true;
  /** O filtro pedido não cruza com o escopo: a rota devolve lista vazia (sem 403). */
  vazio: boolean;
}

type Cruzamento = { ids?: string[]; vazio: boolean };

function cruzar(permitidos: readonly string[] | undefined, pedido?: string): Cruzamento {
  if (permitidos === undefined) return { ids: pedido ? [pedido] : undefined, vazio: false };
  if (pedido) {
    return permitidos.includes(pedido) ? { ids: [pedido], vazio: false } : { ids: [], vazio: true };
  }
  return { ids: [...permitidos], vazio: permitidos.length === 0 };
}

/** Interseção do filtro pedido com o escopo da sessão. */
export function restringir(filtro: FiltroEscopo, escopo: Escopo): FiltroRestrito {
  const empresa = cruzar(escopo.empresaIds, filtro.empresaId);
  const filial = cruzar(escopo.filialIds, filtro.filialId);
  const departamento = cruzar(escopo.departamentoIds, filtro.departamentoId);
  const vazio = empresa.vazio || filial.vazio || departamento.vazio;
  const resultado: FiltroRestrito = { vazio };
  if (empresa.ids) resultado.empresaIds = empresa.ids;
  if (filial.ids) resultado.filialIds = filial.ids;
  if (departamento.ids) {
    resultado.departamentoIds = departamento.ids;
    // Filtro explícito por um setor não traz os registros sem setor.
    if (!filtro.departamentoId && !vazio) resultado.incluirSemDepartamento = true;
  }
  return resultado;
}
