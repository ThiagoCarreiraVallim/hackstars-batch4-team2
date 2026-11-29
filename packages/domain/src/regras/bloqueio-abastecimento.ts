// F04: checklist semanal vencido → bloquear abastecimento no Prime; concluído → liberar.

const HORA_MS = 60 * 60 * 1000;

export interface PoliticaChecklist {
  /** Intervalo máximo entre checklists. */
  periodicidadeDias: number;
  /** Folga após o vencimento antes de bloquear. */
  toleranciaHoras: number;
}

/**
 * @deprecated 7 dias corridos. A política vigente é a do checklist semanal (sexta 17h):
 * `situacaoChecklistSemanal` em `checklist-semanal.ts`. Fica até o painel migrar.
 */
export const POLITICA_CHECKLIST_PADRAO: PoliticaChecklist = {
  periodicidadeDias: 7,
  toleranciaHoras: 0,
};

/** Estado atual do veículo no Prime, do ponto de vista desta regra. */
export type EstadoBloqueio = 'livre' | 'bloqueado_checklist' | 'bloqueado_outro_motivo';

/**
 * Estado a partir do cartão gravado no banco. Bloqueio por checklist = motivo que cita
 * "checklist" (o prefixo `[checklist]` da sincronização ou o texto do gestor).
 */
export function estadoBloqueioCartao(cartao: {
  status: 'liberado' | 'bloqueado';
  motivo: string | null;
}): EstadoBloqueio {
  if (cartao.status === 'liberado') return 'livre';
  return /checklist/i.test(cartao.motivo ?? '') ? 'bloqueado_checklist' : 'bloqueado_outro_motivo';
}

export type DecisaoBloqueio =
  | { acao: 'bloquear'; motivo: string; venceuEm: Date }
  | { acao: 'liberar'; motivo: string }
  | { acao: 'nenhuma'; motivo: string };

/**
 * Momento a partir do qual o veículo pode ser bloqueado (vencimento + tolerância).
 * @deprecated use `prazoDaSemana`/`ultimoPrazoVencido` (checklist-semanal.ts).
 */
export function limiteChecklist(
  ultimoChecklistEm: Date,
  politica = POLITICA_CHECKLIST_PADRAO,
): Date {
  const prazoMs = (politica.periodicidadeDias * 24 + politica.toleranciaHoras) * HORA_MS;
  return new Date(ultimoChecklistEm.getTime() + prazoMs);
}

/** @deprecated use `situacaoChecklistSemanal` (checklist-semanal.ts). */
export function checklistVencido(
  ultimoChecklistEm: Date | null,
  agora: Date,
  politica = POLITICA_CHECKLIST_PADRAO,
): boolean {
  if (!ultimoChecklistEm) return true;
  return agora.getTime() > limiteChecklist(ultimoChecklistEm, politica).getTime();
}

export function decidirBloqueioAbastecimento(entrada: {
  ultimoChecklistEm: Date | null;
  agora: Date;
  estado: EstadoBloqueio;
  politica?: PoliticaChecklist;
}): DecisaoBloqueio {
  const { ultimoChecklistEm, agora, estado, politica = POLITICA_CHECKLIST_PADRAO } = entrada;

  // Bloqueio manual/de outra origem nunca é mexido por esta regra.
  if (estado === 'bloqueado_outro_motivo') {
    return { acao: 'nenhuma', motivo: 'Veículo bloqueado por outro motivo; decisão humana.' };
  }

  const vencido = checklistVencido(ultimoChecklistEm, agora, politica);

  if (vencido && estado === 'livre') {
    const venceuEm = ultimoChecklistEm ? limiteChecklist(ultimoChecklistEm, politica) : agora;
    const motivo = ultimoChecklistEm
      ? `Checklist semanal vencido desde ${venceuEm.toISOString()}.`
      : 'Veículo sem checklist registrado.';
    return { acao: 'bloquear', motivo, venceuEm };
  }

  if (!vencido && estado === 'bloqueado_checklist') {
    return { acao: 'liberar', motivo: 'Checklist em dia.' };
  }

  return { acao: 'nenhuma', motivo: vencido ? 'Já bloqueado por checklist.' : 'Checklist em dia.' };
}
