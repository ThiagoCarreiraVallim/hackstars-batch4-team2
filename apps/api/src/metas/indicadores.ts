// Contas comuns de metas e Nota da Frota sobre as leituras do banco.
import { semanasChecklistEmDia } from '@frota/domain';
import type { EntregaChecklist } from './metas.repositorio';

const SEMANA_MS = 7 * 24 * 60 * 60 * 1000;

/** Janela de leitura das entregas: a semana que começa antes do período também conta. */
export const inicioLeituraEntregas = (inicio: Date) => new Date(inicio.getTime() - SEMANA_MS);

/** Veículo-semanas em dia e total de cada veículo no período [inicio, fim). */
export function checklistsPorVeiculo(
  veiculoIds: readonly string[],
  entregas: readonly EntregaChecklist[],
  periodo: { inicio: Date; fim: Date; agora: Date },
): Map<string, { emDia: number; total: number }> {
  const porVeiculo = new Map<string, Date[]>();
  for (const e of entregas) {
    const lista = porVeiculo.get(e.veiculoId);
    if (lista) lista.push(e.em);
    else porVeiculo.set(e.veiculoId, [e.em]);
  }
  return new Map(
    veiculoIds.map((id) => [
      id,
      semanasChecklistEmDia({ entregas: porVeiculo.get(id) ?? [], ...periodo }),
    ]),
  );
}

/** Soma {emDia, total} dos veículos escolhidos. */
export function somarChecklists(
  mapa: Map<string, { emDia: number; total: number }>,
  veiculoIds: Iterable<string>,
): { emDia: number; total: number } {
  let emDia = 0;
  let total = 0;
  for (const id of veiculoIds) {
    const c = mapa.get(id);
    if (!c) continue;
    emDia += c.emDia;
    total += c.total;
  }
  return { emDia, total };
}
