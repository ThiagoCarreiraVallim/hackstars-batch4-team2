// Filtros da tela do dashboard (#107): o filtro global do topo (#96: empresa, unidade, setor) e
// o período da própria tela (`?periodo=`). Valem para todo widget cuja consulta aceita a chave
// (a API aplica com `aplicarFiltrosAoWidget`); sem período escolhido, cada widget fica como foi
// salvo (sem de/ate = o mês atual).
import { mesCuiaba } from '@frota/domain';
import { lerFiltroGlobal, type Busca } from '../filtro-global/estado';
import type { FiltrosApi } from './api';

export const PERIODOS_DASHBOARD = [
  { valor: 'salvo', rotulo: 'Como foi salvo' },
  { valor: 'mes', rotulo: 'Mês atual' },
  { valor: '3m', rotulo: '3 meses' },
  { valor: '6m', rotulo: '6 meses' },
  { valor: '12m', rotulo: '12 meses' },
] as const;
export type PeriodoDashboard = (typeof PERIODOS_DASHBOARD)[number]['valor'];

const MESES: Record<Exclude<PeriodoDashboard, 'salvo'>, number> = {
  mes: 1,
  '3m': 3,
  '6m': 6,
  '12m': 12,
};

export function lerPeriodo(busca: Busca): PeriodoDashboard {
  const v = Array.isArray(busca.periodo) ? busca.periodo[0] : busca.periodo;
  return PERIODOS_DASHBOARD.some((p) => p.valor === v) ? (v as PeriodoDashboard) : 'salvo';
}

/** "2026-11" menos n meses. */
export function mesAntes(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  const total = a * 12 + (m - 1) - n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** De/até (AAAA-MM, fuso de Cuiabá) do período escolhido; `null` = como foi salvo. */
export function intervaloDoPeriodo(
  periodo: PeriodoDashboard,
  agora: Date,
): { de: string; ate: string } | null {
  if (periodo === 'salvo') return null;
  const ate = mesCuiaba(agora);
  return { de: mesAntes(ate, MESES[periodo] - 1), ate };
}

/**
 * Filtros para `GET /dashboards/:id/dados`. A consulta aceita uma empresa só: com várias
 * marcadas no topo, cada widget fica com a empresa que salvou.
 */
export function filtrosDaBusca(busca: Busca, agora: Date): FiltrosApi {
  const global = lerFiltroGlobal(busca);
  const intervalo = intervaloDoPeriodo(lerPeriodo(busca), agora);
  return {
    ...(global.empresas.length === 1 ? { empresa_id: global.empresas[0] } : {}),
    ...(global.filialId ? { filial_id: global.filialId } : {}),
    ...(global.departamento ? { departamento_id: global.departamento } : {}),
    ...(intervalo ?? {}),
  };
}

/** href do chip de período, mantendo o resto da URL (filtro global). */
export function hrefPeriodo(caminho: string, busca: Busca, periodo: PeriodoDashboard): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(busca)) {
    if (k === 'periodo' || v === undefined) continue;
    for (const x of Array.isArray(v) ? v : [v]) q.append(k, x);
  }
  if (periodo !== 'salvo') q.set('periodo', periodo);
  const s = q.toString();
  return s ? `${caminho}?${s}` : caminho;
}

/** Chips do período da tela, com o atual marcado. */
export function chipsDePeriodo(caminho: string, busca: Busca) {
  const atual = lerPeriodo(busca);
  return PERIODOS_DASHBOARD.map((p) => ({
    valor: p.valor,
    rotulo: p.rotulo,
    href: hrefPeriodo(caminho, busca, p.valor),
    atual: p.valor === atual,
  }));
}
