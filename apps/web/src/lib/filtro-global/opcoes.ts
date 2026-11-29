// Opções do filtro global vindas da API (só no servidor): empresas e unidades de
// /indicadores/opcoes (já no escopo da sessão), setores ativos de /departamentos e a trava do
// gestor de filial (papel ou GET /me/escopo, C4). Falha da API vira lista vazia: o topo continua
// de pé e as telas mostram o erro delas.
import { cache } from 'react';
import { carregarSetoresAtivos } from '../departamentos/cliente';
import { obterEscopo, type Escopo } from '../escopo';
import type { OpcoesIndicadores } from '../indicadores/api';
import { obterIndicadoresApi } from '../indicadores/cliente';
import { escopoPainel } from '../painel/filtros';
import { obterSessao, type Sessao } from '../sessao';
import { codigoDaUnidadePrime, filtroDaSessao, type OpcoesFiltroGlobal } from './cascata';
import { lerFiltroGlobal, type Busca, type FiltroGlobal } from './estado';

export interface FontesFiltroGlobal {
  opcoes: OpcoesIndicadores | null;
  /** Setores ativos de /departamentos (vazio = não deu para saber; usa os de opcoes). */
  ativos: { id: string; nome: string }[];
  escopo: Escopo;
  sessao: Pick<Sessao, 'papeis'> | null;
}

export function montarOpcoesFiltroGlobal(f: FontesFiltroGlobal): OpcoesFiltroGlobal {
  const travado = escopoPainel(f.sessao).travado || f.escopo.filialIds !== undefined;
  const ativos = new Set(f.ativos.map((s) => s.id));
  const departamentos = f.opcoes?.departamentos ?? [];
  return {
    empresas: (f.opcoes?.empresas ?? []).map(({ id, nome }) => ({ id, nome })),
    unidades: (f.opcoes?.filiais ?? []).map((u) => ({
      id: u.id,
      nome: u.nome,
      cidade: u.cidade,
      codigo: codigoDaUnidadePrime(u.unidadePrime),
      empresaId: u.empresaId,
    })),
    setores: (ativos.size ? departamentos.filter((d) => ativos.has(d.id)) : departamentos).map(
      ({ id, nome }) => ({ id, nome }),
    ),
    travado,
  };
}

export interface DependenciasOpcoes {
  opcoes: () => Promise<OpcoesIndicadores>;
  ativos: () => Promise<{ id: string; nome: string }[]>;
  escopo: () => Promise<Escopo>;
  sessao: () => Promise<Pick<Sessao, 'papeis'> | null>;
}

const padrao: DependenciasOpcoes = {
  opcoes: () => obterIndicadoresApi().opcoes(),
  ativos: () => carregarSetoresAtivos(),
  escopo: () => obterEscopo(),
  sessao: () => obterSessao(),
};

export async function carregarOpcoesFiltroGlobal(
  deps: DependenciasOpcoes = padrao,
): Promise<OpcoesFiltroGlobal> {
  const [opcoes, ativos, escopo, sessao] = await Promise.all([
    deps.opcoes().catch(() => null),
    deps.ativos().catch(() => []),
    deps.escopo().catch((): Escopo => ({})),
    deps.sessao().catch(() => null),
  ]);
  return montarOpcoesFiltroGlobal({ opcoes, ativos, escopo, sessao });
}

/** Uma carga por requisição: a casca (topo) e a página dividem o resultado. */
export const opcoesFiltroGlobal = cache(() => carregarOpcoesFiltroGlobal());

/** Filtro da URL já ajustado à sessão (trava do gestor, cascata) e as opções. */
export async function filtroGlobalDaPagina(
  busca: Busca,
  carregar: () => Promise<OpcoesFiltroGlobal> = opcoesFiltroGlobal,
): Promise<{ filtro: FiltroGlobal; opcoes: OpcoesFiltroGlobal }> {
  const opcoes = await carregar();
  return { filtro: filtroDaSessao(lerFiltroGlobal(busca), opcoes), opcoes };
}
