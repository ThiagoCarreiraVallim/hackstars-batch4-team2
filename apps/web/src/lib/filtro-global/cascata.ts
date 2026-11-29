// Opções e regras do popover do filtro global: cascata empresa → unidade, trava do gestor de
// filial (C4) e o resumo do botão do topo. Sem I/O.
import type { FiltroGlobal } from './estado';

export interface EmpresaOpcao {
  id: string;
  nome: string;
}

export interface UnidadeOpcao {
  id: string;
  nome: string;
  cidade: string;
  /** Código da unidade no Prime (AMAZ03…), quando há. */
  codigo: string | null;
  empresaId: string | null;
}

export interface SetorOpcao {
  id: string;
  nome: string;
}

export interface OpcoesFiltroGlobal {
  empresas: EmpresaOpcao[];
  unidades: UnidadeOpcao[];
  /** Departamentos ativos (para o gestor de filial, só os dele). */
  setores: SetorOpcao[];
  /** Gestor de filial: unidade travada no escopo dele, setor só entre os dele. */
  travado: boolean;
}

export const OPCOES_VAZIAS: OpcoesFiltroGlobal = {
  empresas: [],
  unidades: [],
  setores: [],
  travado: false,
};

/** "AMAZ03 - Sorriso" → "AMAZ03". */
export function codigoDaUnidadePrime(unidadePrime: string | null | undefined): string | null {
  return unidadePrime?.split(' - ')[0]?.trim() || null;
}

/** Nome curto da unidade: a cidade (ou o nome). */
export function nomeUnidade(u: Pick<UnidadeOpcao, 'nome' | 'cidade'>): string {
  return u.cidade?.trim() || u.nome;
}

/** "Sorriso (AMAZ03)"; sem código, só o nome. */
export function rotuloUnidade(u: UnidadeOpcao): string {
  return u.codigo ? `${nomeUnidade(u)} (${u.codigo})` : nomeUnidade(u);
}

/** Unidades das empresas escolhidas (nenhuma escolhida = todas). */
export function unidadesDasEmpresas(
  unidades: readonly UnidadeOpcao[],
  empresas: readonly string[],
): UnidadeOpcao[] {
  if (!empresas.length) return [...unidades];
  return unidades.filter((u) => !!u.empresaId && empresas.includes(u.empresaId));
}

/** Liga ou desliga uma empresa e tira a unidade que ficou fora das empresas escolhidas. */
export function alternarEmpresa(
  f: FiltroGlobal,
  empresaId: string | null,
  unidades: readonly UnidadeOpcao[],
): FiltroGlobal {
  const atual = new Set(f.empresas);
  if (empresaId === null) atual.clear();
  else if (atual.has(empresaId)) atual.delete(empresaId);
  else atual.add(empresaId);
  return ajustarCascata({ ...f, empresas: [...atual] }, unidades);
}

/** Unidade escolhida precisa ser de uma das empresas escolhidas. */
export function ajustarCascata(f: FiltroGlobal, unidades: readonly UnidadeOpcao[]): FiltroGlobal {
  if (!f.filialId || !f.empresas.length) return f;
  const unidade = unidades.find((u) => u.id === f.filialId);
  if (!unidade) return f;
  if (unidade.empresaId && f.empresas.includes(unidade.empresaId)) return f;
  const { filialId: _fora, ...resto } = f;
  return resto;
}

/**
 * Filtro que vale para a sessão. Gestor de filial: sem empresa nem unidade (a API aplica o
 * escopo dele) e setor só se for um dos dele. Os outros: cascata empresa → unidade.
 */
export function filtroDaSessao(f: FiltroGlobal, opcoes: OpcoesFiltroGlobal): FiltroGlobal {
  if (opcoes.travado) {
    const setor = opcoes.setores.some((s) => s.id === f.departamento) ? f.departamento : undefined;
    return setor ? { empresas: [], departamento: setor } : { empresas: [] };
  }
  return ajustarCascata(f, opcoes.unidades);
}

/** Unidade travada do gestor (a única do escopo dele), se houver. */
export function unidadeTravada(opcoes: OpcoesFiltroGlobal): UnidadeOpcao | null {
  return opcoes.travado && opcoes.unidades.length === 1 ? opcoes.unidades[0]! : null;
}

/** Unidade escolhida no filtro (ou a travada do gestor), se estiver nas opções. */
export function unidadeEscolhida(f: FiltroGlobal, opcoes: OpcoesFiltroGlobal): UnidadeOpcao | null {
  if (opcoes.travado) return unidadeTravada(opcoes);
  return opcoes.unidades.find((u) => u.id === f.filialId) ?? null;
}

/** Resumo do botão do topo: "Amazônia · Sorriso · Operação" ou "Toda a frota". */
export function resumoFiltroGlobal(f: FiltroGlobal, opcoes: OpcoesFiltroGlobal): string {
  const partes: string[] = [];
  if (opcoes.travado) {
    const unidade = unidadeTravada(opcoes);
    partes.push(unidade ? nomeUnidade(unidade) : 'Sua unidade');
  } else {
    if (f.empresas.length) {
      const nomes = f.empresas.map((id) => opcoes.empresas.find((e) => e.id === id)?.nome);
      partes.push(
        nomes.length > 2 ? `${nomes.length} empresas` : nomes.map((n) => n ?? 'Empresa').join(', '),
      );
    }
    if (f.filialId) {
      const unidade = opcoes.unidades.find((u) => u.id === f.filialId);
      partes.push(unidade ? nomeUnidade(unidade) : 'Unidade');
    }
  }
  if (f.departamento) {
    partes.push(opcoes.setores.find((s) => s.id === f.departamento)?.nome ?? 'Setor');
  }
  return partes.length ? partes.join(' · ') : 'Toda a frota';
}

/** Quantos campos estão filtrados (empresa, unidade, setor). */
export function camposFiltrados(f: FiltroGlobal): number {
  return (f.empresas.length ? 1 : 0) + (f.filialId ? 1 : 0) + (f.departamento ? 1 : 0);
}

/**
 * O item está no recorte do filtro? Para listas que a API não filtra (veículos, chamados).
 * Item sem empresa resolve pela unidade (`unidades`); campo ausente não restringe.
 */
export function dentroDoFiltroGlobal(
  item: { empresaId?: string | null; filialId?: string | null; departamentoId?: string | null },
  f: FiltroGlobal,
  unidades: readonly UnidadeOpcao[] = [],
): boolean {
  if (f.filialId && item.filialId !== undefined && item.filialId !== f.filialId) return false;
  if (f.departamento && item.departamentoId !== undefined && item.departamentoId !== f.departamento)
    return false;
  if (f.empresas.length) {
    const empresa =
      item.empresaId ?? unidades.find((u) => u.id === item.filialId)?.empresaId ?? null;
    if (!empresa || !f.empresas.includes(empresa)) return false;
  }
  return true;
}
