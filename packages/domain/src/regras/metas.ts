// F13: metas por departamento e filial (gasto: menor é melhor) e o resultado em % da meta.
// A meta mais específica vigente na competência vale; departamento sem meta própria herda o
// padrão do grupo ("padrão para departamento novo").
import { inicioDaSemana, prazoDaSemana, situacaoChecklistSemanal } from './checklist-semanal';

export type FaixaMeta = 'ok' | 'atencao' | 'critico';

/** Meta de checklists em dia (%) quando a meta não diz outra. */
export const META_CHECKLIST_PADRAO = 90;

/** Realizado em % da meta (inteiro). null = meta ≤ 0 ou sem realizado. */
export function percentualDaMeta(
  realizado: number | null | undefined,
  meta: number | null | undefined,
): number | null {
  if (realizado === null || realizado === undefined || !Number.isFinite(realizado)) return null;
  if (meta === null || meta === undefined || !Number.isFinite(meta) || meta <= 0) return null;
  return Math.round((realizado / meta) * 100);
}

/** Gasto: até 100 % ok, até 105 % atenção, acima crítico. */
export function faixaMeta(pct: number): FaixaMeta {
  if (pct <= 100) return 'ok';
  if (pct <= 105) return 'atencao';
  return 'critico';
}

/** Checklists em dia (maior é melhor): ok na meta, atenção a partir de 70 %, crítico abaixo. */
export function faixaChecklistMeta(pct: number, meta = META_CHECKLIST_PADRAO): FaixaMeta {
  if (pct >= meta) return 'ok';
  if (pct >= 70) return 'atencao';
  return 'critico';
}

export interface MetaVigente {
  /** null = todas as filiais. */
  filialId: string | null;
  /** null = padrão para qualquer departamento sem meta própria. */
  departamentoId: string | null;
  /** 1º dia do mês (00:00 UTC) a partir do qual vale. */
  competenciaInicio: Date;
  ativo?: boolean;
}

/** 0 = mais específica. */
function nivel(m: MetaVigente, filialId: string, departamentoId: string | null): number | null {
  const filialOk = m.filialId === null || m.filialId === filialId;
  const depOk = m.departamentoId === null || m.departamentoId === departamentoId;
  if (!filialOk || !depOk) return null;
  if (m.filialId !== null && m.departamentoId !== null) return 0;
  if (m.filialId === null && m.departamentoId !== null) return 1;
  if (m.filialId !== null) return 2;
  return 3;
}

/**
 * A meta que vale para a filial e o departamento na competência: (filial + departamento) >
 * (todas as filiais + departamento) > (filial + sem departamento) > padrão do grupo. No mesmo
 * nível, a de `competenciaInicio` mais recente (já vigente). Sem nenhuma: null.
 */
export function resolverMeta<T extends MetaVigente>(
  metas: readonly T[],
  alvo: { filialId: string; departamentoId: string | null; competencia: Date },
): T | null {
  let melhor: { meta: T; nivel: number } | null = null;
  for (const m of metas) {
    if (m.ativo === false) continue;
    if (m.competenciaInicio.getTime() > alvo.competencia.getTime()) continue;
    const n = nivel(m, alvo.filialId, alvo.departamentoId);
    if (n === null) continue;
    if (
      !melhor ||
      n < melhor.nivel ||
      (n === melhor.nivel &&
        m.competenciaInicio.getTime() > melhor.meta.competenciaInicio.getTime())
    ) {
      melhor = { meta: m, nivel: n };
    }
  }
  return melhor?.meta ?? null;
}

/**
 * Quanto o gasto passou da meta, em R$: `gasto × (1 − 100 / pct)`. Positivo = acima da meta,
 * negativo = economia. `pct` nulo ou ≤ 0 = 0.
 */
export function excessoEmReais({ gasto, pct }: { gasto: number; pct: number | null }): number {
  if (pct === null || pct <= 0 || !Number.isFinite(gasto)) return 0;
  return Math.round(gasto * (1 - 100 / pct) * 100) / 100;
}

const SEMANA_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Checklists em dia de um veículo no período [inicio, fim): cada semana cujo prazo (sexta 17h,
 * Cuiabá) cai no período e já passou conta uma vez; está em dia se o status no fim da semana
 * (ou agora, na semana corrente) não é `bloqueado`. `entregas` = checklists não recusados.
 */
export function semanasChecklistEmDia(entrada: {
  entregas: readonly Date[];
  inicio: Date;
  fim: Date;
  agora: Date;
  politicaInicio?: Date;
}): { emDia: number; total: number } {
  const { entregas, inicio, fim, agora, politicaInicio } = entrada;
  const limite = Math.min(fim.getTime(), agora.getTime() + 1);
  let emDia = 0;
  let total = 0;
  for (let semana = inicioDaSemana(inicio).getTime(); semana < fim.getTime(); semana += SEMANA_MS) {
    const prazo = prazoDaSemana(new Date(semana)).getTime();
    if (prazo < inicio.getTime() || prazo >= limite) continue;
    if (politicaInicio && prazo < politicaInicio.getTime()) continue;
    const avaliarEm = new Date(Math.min(semana + SEMANA_MS - 1, agora.getTime()));
    const ate = avaliarEm.getTime();
    const situacao = situacaoChecklistSemanal({
      entreguesEm: entregas.filter((d) => d.getTime() <= ate),
      agora: avaliarEm,
    });
    total += 1;
    if (situacao.status !== 'bloqueado') emDia += 1;
  }
  return { emDia, total };
}
