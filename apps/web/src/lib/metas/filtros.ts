// Filtros das telas de metas, Nota da Frota e diretoria, ligados aos searchParams:
// período (Mês atual / 3 meses / 6 meses / Ano), empresa, cidade, filial e departamento.
import type { PeriodoFiltro } from '@frota/ui';
import { lerFiltroGlobal } from '../filtro-global/estado';
import type { Consulta } from './api';

export type Busca = Record<string, string | string[] | undefined>;

export interface FiltrosTela {
  periodo: PeriodoFiltro;
  /** Empresas do filtro global, `a,b` (a API aceita a lista). */
  empresa?: string;
  cidade?: string;
  /** Unidade do filtro global (`filial_id` na URL). */
  filial?: string;
  departamento?: string;
  /** Detalhe de um mês (AAAA-MM), ex.: clique no gráfico da diretoria. */
  mes?: string;
}

const PERIODOS: PeriodoFiltro[] = ['mes', '3m', '6m', 'ano'];
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;

/**
 * Lê os filtros da URL. Empresa (lista `a,b`), unidade (`filial_id`) e setor (`departamento`)
 * vêm do filtro global do topo (lib/filtro-global); período, cidade e mês são da tela.
 */
export function lerFiltros(busca: Busca): FiltrosTela {
  const periodo = um(busca.periodo) as PeriodoFiltro | undefined;
  const mes = um(busca.mes);
  const cidade = um(busca.cidade);
  const global = lerFiltroGlobal(busca);
  return {
    periodo: periodo && PERIODOS.includes(periodo) ? periodo : 'mes',
    empresa: global.empresas.length ? global.empresas.join(',') : undefined,
    cidade: cidade && cidade.length <= 100 ? cidade : undefined,
    filial: global.filialId,
    departamento: global.departamento,
    mes: mes && MES.test(mes) ? mes : undefined,
  };
}

/** Mês corrente em Mato Grosso (UTC-4), AAAA-MM. */
export function mesAtualMt(agora: Date): string {
  return new Date(agora.getTime() - 4 * 3_600_000).toISOString().slice(0, 7);
}

/** AAAA-MM deslocado `n` meses. */
export function somarMeses(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** Período da API (de/ate em AAAA-MM). */
export function periodoDaApi(f: FiltrosTela, agora: Date): { de: string; ate: string } {
  if (f.mes) return { de: f.mes, ate: f.mes };
  const ate = mesAtualMt(agora);
  const de =
    f.periodo === '3m'
      ? somarMeses(ate, -2)
      : f.periodo === '6m'
        ? somarMeses(ate, -5)
        : f.periodo === 'ano'
          ? `${ate.slice(0, 4)}-01`
          : ate;
  return { de, ate };
}

/** Query da API em snake_case. */
export function consultaDaApi(
  f: FiltrosTela,
  agora: Date,
  { comDepartamento = true } = {},
): Consulta {
  return {
    ...periodoDaApi(f, agora),
    empresa: f.empresa,
    cidade: f.cidade,
    filial_id: f.filial,
    departamento: comDepartamento ? f.departamento : undefined,
  };
}

/** href da mesma tela com os filtros atuais e as mudanças (valor vazio remove). */
export function hrefCom(base: string, busca: Busca, mudancas: Record<string, string | undefined>) {
  const atual = Object.fromEntries(
    Object.entries(busca)
      .map(([k, v]) => [k, um(v)])
      .filter((e): e is [string, string] => !!e[1]),
  );
  const q = new URLSearchParams(
    Object.entries({ ...atual, ...mudancas }).filter((e): e is [string, string] => !!e[1]),
  ).toString();
  return q ? `${base}?${q}` : base;
}

const NOMES_MES = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

/** "2026-11" → "nov/26". */
export function rotuloMes(mes: string): string {
  return `${NOMES_MES[Number(mes.slice(5, 7)) - 1]}/${mes.slice(2, 4)}`;
}

/** "nov/26" ou "set/26 a nov/26". */
export function rotuloPeriodo(p: { de: string; ate: string }): string {
  return p.de === p.ate ? rotuloMes(p.de) : `${rotuloMes(p.de)} a ${rotuloMes(p.ate)}`;
}
