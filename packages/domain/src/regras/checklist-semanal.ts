// F04/C2: checklist semanal com prazo na sexta às 17h (America/Cuiaba). Sem entrega até o
// prazo, o veículo fica bloqueado; entrega fora do prazo fica em aprovação e é aprovada
// sozinha em 10 min (ou na hora, pelo gestor). O status é calculado na leitura (preguiçoso):
// fica certo mesmo se o job de aprovação ou de bloqueio atrasar.
import type { ChecklistPrazoSituacao, ChecklistSemanaStatus } from '../schemas';

/** Dia do prazo, no padrão de `Date.getDay()` (5 = sexta). */
export const PRAZO_DIA_SEMANA = 5;
/** Hora do prazo, no relógio de Cuiabá. */
export const PRAZO_HORA = 17;
/** Minutos que a entrega fora do prazo espera antes da aprovação automática. */
export const APROVACAO_AUTOMATICA_MIN = 10;

const MINUTO_MS = 60 * 1000;
const HORA_MS = 60 * MINUTO_MS;
const DIA_MS = 24 * HORA_MS;
const SEMANA_MS = 7 * DIA_MS;
/** Cuiabá: UTC-4 fixo, sem horário de verão. */
const FUSO_CUIABA_MS = -4 * HORA_MS;

/** Campos UTC deste Date = relógio de Cuiabá. */
const relogioCuiaba = (d: Date) => new Date(d.getTime() + FUSO_CUIABA_MS);

/** Segunda-feira 00:00 (Cuiabá) da semana de `agora`. */
export function inicioDaSemana(agora: Date): Date {
  const local = relogioCuiaba(agora);
  const desdeSegunda = (local.getUTCDay() + 6) % 7;
  const meiaNoite = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return new Date(meiaNoite - desdeSegunda * DIA_MS - FUSO_CUIABA_MS);
}

/** Sexta 17:00 (Cuiabá) da semana de `agora`. */
export function prazoDaSemana(agora: Date): Date {
  const diasAteOPrazo = (PRAZO_DIA_SEMANA + 6) % 7; // segunda = 0
  return new Date(inicioDaSemana(agora).getTime() + diasAteOPrazo * DIA_MS + PRAZO_HORA * HORA_MS);
}

/** O prazo desta semana, se `agora` já chegou nele; senão, o da semana anterior. */
export function ultimoPrazoVencido(agora: Date): Date {
  const prazo = prazoDaSemana(agora);
  return agora.getTime() >= prazo.getTime() ? prazo : new Date(prazo.getTime() - SEMANA_MS);
}

/** Checklist entregue fora do prazo, esperando a aprovação (automática ou do gestor). */
export interface PendenteAprovacao {
  enviadoEm: Date;
  aprovacaoAte: Date;
}

export interface EntradaChecklistSemanal {
  /** Entregas aceitas do veículo (no prazo ou já aprovadas). */
  entreguesEm: Date[];
  /** O checklist em aprovação do veículo, se houver. */
  pendente?: PendenteAprovacao;
  agora: Date;
  /**
   * Início da política (virada): prazos anteriores a esta data não bloqueiam. Sem ele, todo
   * prazo vencido sem entrega bloqueia.
   */
  politicaInicio?: Date;
}

export interface SituacaoChecklistSemanal {
  status: ChecklistSemanaStatus;
  /** Em `bloqueado`/`em_aprovacao`, o prazo que venceu; nos outros, o desta semana. */
  prazo: Date;
  /** A entrega mais recente (inclui a que está em aprovação). */
  ultimoEm?: Date;
  /** Só em `em_aprovacao`: quando vira aprovado automático. */
  aprovacaoAte?: Date;
}

const maisRecente = (datas: Date[]) =>
  datas.length ? new Date(Math.max(...datas.map((d) => d.getTime()))) : undefined;

/** Status do checklist semanal de um veículo (contrato C2). */
export function situacaoChecklistSemanal({
  entreguesEm,
  pendente,
  agora,
  politicaInicio,
}: EntradaChecklistSemanal): SituacaoChecklistSemanal {
  const t = agora.getTime();
  // 1. aprovação automática preguiçosa: vencido o prazo da aprovação, conta como entregue
  const aprovado = pendente && pendente.aprovacaoAte.getTime() <= t;
  const entregas = aprovado ? [...entreguesEm, pendente.enviadoEm] : entreguesEm;
  const ultimoEm = maisRecente(
    pendente && !aprovado ? [...entregas, pendente.enviadoEm] : entregas,
  );
  const comUltimo = ultimoEm ? { ultimoEm } : {};
  const vencido = ultimoPrazoVencido(agora);

  // 2. em aprovação
  if (pendente && !aprovado) {
    return {
      status: 'em_aprovacao',
      prazo: vencido,
      aprovacaoAte: pendente.aprovacaoAte,
      ...comUltimo,
    };
  }

  // 3. bloqueado: nada entregue na semana do último prazo vencido
  const contaParaBloqueio = !politicaInicio || vencido.getTime() >= politicaInicio.getTime();
  const desde = inicioDaSemana(vencido).getTime();
  if (contaParaBloqueio && !entregas.some((d) => d.getTime() >= desde)) {
    return { status: 'bloqueado', prazo: vencido, ...comUltimo };
  }

  const prazo = prazoDaSemana(agora);
  // 4. entregue nesta semana
  const semana = inicioDaSemana(agora).getTime();
  if (entregas.some((d) => d.getTime() >= semana)) {
    return { status: 'entregue', prazo, ...comUltimo };
  }

  // 5. vence nas próximas 24 h
  const restante = prazo.getTime() - t;
  if (restante > 0 && restante <= DIA_MS) return { status: 'vence_24h', prazo, ...comUltimo };

  // 6. ainda no prazo
  return { status: 'pendente', prazo, ...comUltimo };
}

export type DecisaoRecebimento =
  | { prazoSituacao: Extract<ChecklistPrazoSituacao, 'no_prazo'>; motivo: string }
  | {
      prazoSituacao: Extract<ChecklistPrazoSituacao, 'em_aprovacao'>;
      aprovacaoAte: Date;
      motivo: string;
    };

/**
 * Como o checklist que chega agora entra: no prazo (libera o cartão) ou em aprovação, quando
 * o veículo já estava bloqueado. Um pendente em aprovação passa o mesmo `aprovacaoAte` ao novo
 * (reenviar não estica a espera).
 */
export function decidirRecebimento(entrada: EntradaChecklistSemanal): DecisaoRecebimento {
  const { pendente, agora } = entrada;
  if (pendente && pendente.aprovacaoAte.getTime() > agora.getTime()) {
    return {
      prazoSituacao: 'em_aprovacao',
      aprovacaoAte: pendente.aprovacaoAte,
      motivo: 'Já há um checklist em aprovação; o novo segue o mesmo prazo.',
    };
  }
  if (situacaoChecklistSemanal(entrada).status === 'bloqueado') {
    return {
      prazoSituacao: 'em_aprovacao',
      aprovacaoAte: new Date(agora.getTime() + APROVACAO_AUTOMATICA_MIN * MINUTO_MS),
      motivo: `Entregue depois do prazo; aprovação automática em ${APROVACAO_AUTOMATICA_MIN} min.`,
    };
  }
  return { prazoSituacao: 'no_prazo', motivo: 'Checklist entregue no prazo.' };
}

/** Checklists em aprovação cujo prazo de aprovação automática já chegou. */
export function checklistsParaAprovarAutomatico<T extends { aprovacaoAte: Date }>(
  pendentes: T[],
  agora: Date,
): T[] {
  return pendentes.filter((p) => p.aprovacaoAte.getTime() <= agora.getTime());
}

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** Texto do bloqueio, ex.: "Checklist semanal não entregue até sexta, 05/12 às 17:00". */
export function motivoBloqueioChecklist(prazo: Date): string {
  const l = relogioCuiaba(prazo);
  const data = `${doisDigitos(l.getUTCDate())}/${doisDigitos(l.getUTCMonth() + 1)}`;
  const hora = `${doisDigitos(l.getUTCHours())}:${doisDigitos(l.getUTCMinutes())}`;
  return `Checklist semanal não entregue até ${DIAS[l.getUTCDay()]}, ${data} às ${hora}`;
}
