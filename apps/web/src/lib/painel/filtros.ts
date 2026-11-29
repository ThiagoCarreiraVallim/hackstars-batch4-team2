// Filtros do painel em searchParams (`de`, `ate`, `empresa`, `cidade`, `filial_id`,
// `departamento`) e o recorte que cada perfil vê. O servidor da API aplica o escopo de novo (C4).
import type { Role } from '@frota/auth';
import { lerFiltroGlobal } from '../filtro-global/estado';
import type { ConsultaIndicadores, OpcoesIndicadores } from '../indicadores/api';
import type { Periodo } from './periodo';

export type Busca = Record<string, string | string[] | undefined>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export interface FiltrosPainel {
  empresa: string[];
  cidade?: string;
  filialId?: string;
  departamento?: string;
}

/**
 * Perfil que só vê a própria unidade e os setores dele (gestor de filial). Travado, a tela não
 * manda recorte: a API aplica o escopo da sessão (C4, filial e setores) em /indicadores/*.
 */
export interface EscopoPainel {
  travado: boolean;
}

type ComPapeis = { papeis: readonly Role[] } | null;

/** Gestão de frota e diretoria veem a rede toda e a comparação entre empresas. */
const PAPEIS_REDE: readonly Role[] = ['gestao_frota', 'diretoria', 'admin_ti'];

export function vePorEmpresa(sessao: ComPapeis): boolean {
  return !!sessao?.papeis.some((p) => p === 'gestao_frota' || p === 'diretoria');
}

/** Gestor de filial sem papel de rede fica travado (a área vem do escopo da sessão na API). */
export function escopoPainel(sessao: ComPapeis): EscopoPainel {
  const rede = !!sessao?.papeis.some((p) => PAPEIS_REDE.includes(p));
  const gestorFilial = !!sessao?.papeis.includes('gestor_filial');
  return { travado: gestorFilial && !rede };
}

/**
 * Lê e valida os filtros. Empresa, unidade e setor vêm do filtro global do topo
 * (lib/filtro-global). Quem está travado não escolhe empresa nem unidade; o setor vale (a API
 * confere se é um dos setores da sessão, C4).
 */
export function lerFiltros(busca: Busca, escopo: EscopoPainel): FiltrosPainel {
  const global = lerFiltroGlobal(busca);
  if (escopo.travado) {
    return global.departamento
      ? { empresa: [], departamento: global.departamento }
      : { empresa: [] };
  }
  const cidade = um(busca.cidade)?.trim().slice(0, 80) || undefined;
  return {
    empresa: global.empresas,
    cidade,
    filialId: global.filialId,
    departamento: global.departamento,
  };
}

export function consulta(f: FiltrosPainel, p: { de: string; ate: string }): ConsultaIndicadores {
  return {
    de: p.de,
    ate: p.ate,
    empresa: f.empresa.length ? f.empresa : undefined,
    cidade: f.cidade,
    filialId: f.filialId,
    departamento: f.departamento,
  };
}

/**
 * Quantos filtros da própria tela estão ligados (botão "⚙ Filtros (n)"): cidade (drill) e
 * período. Empresa, unidade e setor contam no botão do topo (filtro global).
 */
export function filtrosAtivos(f: FiltrosPainel, periodo: Periodo): number {
  return (f.cidade ? 1 : 0) + (periodo.atalho === '12m' ? 0 : 1);
}

export type DimensaoLocal = 'empresa' | 'cidade' | 'filial';

/**
 * Dimensão de "Por <local>" (como `locDim`): unidade travada ou escolhida → filial; sem
 * empresa → empresa; senão filial. O v14 trocou o filtro de cidade pelo de unidade, então a
 * cidade só aparece quando vem na URL (drill).
 */
export function dimensaoLocal(escopo: EscopoPainel, f: FiltrosPainel): DimensaoLocal {
  if (escopo.travado || f.filialId) return 'filial';
  if (!f.empresa.length && !f.cidade) return 'empresa';
  return 'filial';
}

export const ROTULO_LOCAL: Record<DimensaoLocal, string> = {
  empresa: 'empresa',
  cidade: 'cidade',
  filial: 'unidade',
};

/** Rótulo da unidade: código do Prime (AMAZ01…) ou o nome. */
export function rotuloFilial(f: { nome: string; unidadePrime: string | null }): string {
  return f.unidadePrime?.split(' - ')[0]?.trim() || f.nome;
}

/** "Grupo", as empresas escolhidas ou a unidade, mais setor e período. */
export function resumoFiltros(
  f: FiltrosPainel,
  periodo: Periodo,
  opcoes: OpcoesIndicadores | null,
  escopo: EscopoPainel,
): string {
  const partes: string[] = [];
  if (escopo.travado) partes.push('Sua unidade');
  else if (f.filialId) {
    const filial = opcoes?.filiais.find((x) => x.id === f.filialId);
    partes.push(filial ? rotuloFilial(filial) : 'Unidade escolhida');
  } else if (f.empresa.length) {
    partes.push(
      f.empresa
        .map((id) => opcoes?.empresas.find((e) => e.id === id)?.nome ?? 'Empresa')
        .join(', '),
    );
  } else partes.push('Grupo');
  if (f.cidade) partes.push(f.cidade);
  if (f.departamento) {
    partes.push(opcoes?.departamentos.find((d) => d.id === f.departamento)?.nome ?? 'Setor');
  }
  partes.push(periodo.rotulo.replace(' (mês atual em andamento)', ''));
  return partes.join(' · ');
}

/** href com mudanças nos searchParams (valor vazio/undefined apaga a chave). */
export function hrefCom(
  caminho: string,
  busca: Busca,
  mudancas: Record<string, string | undefined | null>,
): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(busca)) {
    const valor = um(v);
    if (valor) q.set(k, valor);
  }
  for (const [k, v] of Object.entries(mudancas)) {
    if (v) q.set(k, v);
    else q.delete(k);
  }
  const s = q.toString();
  return s ? `${caminho}?${s}` : caminho;
}

/** Só os filtros (sem aba nem visões), para levar a outra página (drill, detalhar). */
export function buscaDosFiltros(busca: Busca): Busca {
  const chaves = ['de', 'ate', 'empresa', 'cidade', 'filial_id', 'departamento'];
  return Object.fromEntries(Object.entries(busca).filter(([k]) => chaves.includes(k)));
}
