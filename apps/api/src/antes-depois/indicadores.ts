// Cálculo dos indicadores do "Antes x depois" (sem banco). Checklist em dia = status C2 da
// semana diferente de `bloqueado` (situacaoChecklistSemanal, a mesma regra de
// GET /checklists/semana). Chamado no prazo = resolvido até o prazo ou ainda aberto dentro dele.
import { situacaoChecklistSemanal } from '@frota/domain';
import { DIAS_CHAMADOS, type IndicadoresAntesDepois } from './antes-depois.schema';

const HORA_MS = 3600 * 1000;
const DIA_MS = 24 * HORA_MS;
/** Entregas lidas por veículo (como JANELA_ENTREGAS_MS do checklist semanal). */
export const JANELA_ENTREGAS_MS = 21 * DIA_MS;

export interface VeiculoIndicador {
  id: string;
  simulado: boolean;
}

export interface ChecklistIndicador {
  veiculoId: string;
  criadoEm: Date;
  prazoSituacao: string;
  aprovacaoAte: Date | null;
  simulado: boolean;
}

export interface ChamadoIndicador {
  status: string;
  responsavel: string | null;
  abertoEm: Date;
  /** Prazo da categoria (C5); sem ele, `abertoEm + slaHoras`. */
  prazoEm: Date | null;
  slaHoras: number;
  resolvidoEm: Date | null;
  simulado: boolean;
}

export function pct(parte: number, total: number): number | null {
  return total > 0 ? Math.round((parte * 100) / total) : null;
}

/** Status C2 de cada veículo a partir das entregas (mesma montagem do checklist semanal). */
export function veiculosEmDia(
  veiculos: VeiculoIndicador[],
  checklists: ChecklistIndicador[],
  agora: Date,
  politicaInicio?: Date,
): number {
  return veiculos.filter((v) => {
    const doVeiculo = checklists
      .filter((c) => c.veiculoId === v.id && c.prazoSituacao !== 'recusado')
      .sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime());
    const pendente = doVeiculo.find((c) => c.prazoSituacao === 'em_aprovacao' && c.aprovacaoAte);
    const situacao = situacaoChecklistSemanal({
      entreguesEm: doVeiculo
        .filter((c) => c.prazoSituacao !== 'em_aprovacao')
        .map((c) => c.criadoEm),
      pendente: pendente
        ? { enviadoEm: pendente.criadoEm, aprovacaoAte: pendente.aprovacaoAte! }
        : undefined,
      agora,
      politicaInicio,
    });
    return situacao.status !== 'bloqueado';
  }).length;
}

export function prazoDoChamado(c: ChamadoIndicador): Date {
  return c.prazoEm ?? new Date(c.abertoEm.getTime() + c.slaHoras * HORA_MS);
}

export function chamadoNoPrazo(c: ChamadoIndicador, agora: Date): boolean {
  const fim = c.status === 'resolvido' ? (c.resolvidoEm ?? agora) : agora;
  return fim.getTime() <= prazoDoChamado(c).getTime();
}

export function inicioPeriodoChamados(agora: Date): Date {
  return new Date(agora.getTime() - DIAS_CHAMADOS * DIA_MS);
}

export function calcularIndicadores(p: {
  veiculos: VeiculoIndicador[];
  checklists: ChecklistIndicador[];
  /** Abertos no período (a consulta já filtra). Cancelados não contam. */
  chamados: ChamadoIndicador[];
  agora: Date;
  politicaInicio?: Date;
}): IndicadoresAntesDepois {
  const emDia = veiculosEmDia(p.veiculos, p.checklists, p.agora, p.politicaInicio);
  const chamados = p.chamados.filter((c) => c.status !== 'cancelado');
  const comResponsavel = chamados.filter((c) => !!c.responsavel?.trim()).length;
  const noPrazo = chamados.filter((c) => chamadoNoPrazo(c, p.agora)).length;
  const linhas = [...p.veiculos, ...p.checklists, ...chamados];
  return {
    checklistsEmDia: { emDia, total: p.veiculos.length, pct: pct(emDia, p.veiculos.length) },
    chamadosComResponsavel: {
      comResponsavel,
      total: chamados.length,
      pct: pct(comResponsavel, chamados.length),
    },
    chamadosNoPrazo: { noPrazo, total: chamados.length, pct: pct(noPrazo, chamados.length) },
    periodoChamados: { de: inicioPeriodoChamados(p.agora), ate: p.agora },
    atualizadoEm: p.agora,
    simulado: linhas.length > 0 && linhas.every((l) => l.simulado),
  };
}
