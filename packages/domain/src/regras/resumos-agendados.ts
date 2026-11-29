// #104: resumos que o gestor assina para receber pelo WhatsApp. Horários no relógio de Cuiabá
// (UTC-4 fixo, sem horário de verão). O tick da API pergunta `resumoDevido` a cada volta: o
// resumo sai uma vez por agendamento (idempotente por período) e só dentro da janela de envio,
// para quem assina no meio da semana não receber na hora um resumo atrasado.
import type { Papel, TipoResumo } from '../schemas';

const MINUTO_MS = 60 * 1000;
const HORA_MS = 60 * MINUTO_MS;
/** Cuiabá: UTC-4 fixo. */
const FUSO_CUIABA_MS = -4 * HORA_MS;

/** Depois do horário marcado, o resumo ainda sai por até 3 h (API fora do ar, deploy). */
export const JANELA_ENVIO_RESUMO_MS = 3 * HORA_MS;

/** `dia`: semanal = dia da semana ISO (1 = segunda … 7 = domingo); mensal = dia do mês. */
export interface AgendaResumo {
  tipo: TipoResumo;
  /** HH:MM em Cuiabá. */
  horario: string;
  dia: number | null;
}

export const HORARIO_RESUMO_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Até 28 para o resumo sair todo mês (fevereiro incluso). */
export const DIA_MES_MAX_RESUMO = 28;

export const AGENDA_PADRAO_RESUMO: Record<TipoResumo, Omit<AgendaResumo, 'tipo'>> = {
  semanal_filial: { horario: '08:00', dia: 1 },
  mensal_diretoria: { horario: '08:00', dia: 1 },
  diario_bloqueios: { horario: '07:00', dia: null },
};

export const TITULOS_RESUMO: Record<TipoResumo, string> = {
  semanal_filial: 'Resumo semanal da filial',
  mensal_diretoria: 'Fechamento mensal da diretoria',
  diario_bloqueios: 'Bloqueios do dia',
};

export const DESCRICOES_RESUMO: Record<TipoResumo, string> = {
  semanal_filial:
    'Gasto da semana contra a anterior, bloqueios, checklists em dia, chamados atrasados e 3 destaques.',
  mensal_diretoria:
    'Gasto do mês por empresa, economia possível, nota da frota e ranking das filiais.',
  diario_bloqueios: 'Bloqueios de cartão do dia anterior e veículos que seguem bloqueados.',
};

/** Quem pode assinar cada resumo (as ferramentas ainda aplicam o escopo C4 de cada pessoa). */
export const PAPEIS_RESUMO: Record<TipoResumo, readonly Papel[]> = {
  semanal_filial: ['gestor_filial', 'gestao_frota'],
  mensal_diretoria: ['diretoria', 'gestao_frota', 'financeiro'],
  diario_bloqueios: ['gestor_filial', 'gestao_frota'],
};

/** Resumos que alguém com estes papéis pode assinar, na ordem de `TITULOS_RESUMO`. */
export function tiposResumoDoPapel(papeis: readonly string[]): TipoResumo[] {
  return (Object.keys(PAPEIS_RESUMO) as TipoResumo[]).filter((t) =>
    PAPEIS_RESUMO[t].some((p) => papeis.includes(p)),
  );
}

/** Mensagem do problema na agenda, ou null se ela vale para o tipo. */
export function problemaNaAgendaResumo(agenda: AgendaResumo): string | null {
  if (!HORARIO_RESUMO_REGEX.test(agenda.horario)) return 'Horário inválido: use HH:MM.';
  const { tipo, dia } = agenda;
  if (tipo === 'diario_bloqueios') {
    return dia === null ? null : 'O resumo diário não tem dia.';
  }
  const max = tipo === 'semanal_filial' ? 7 : DIA_MES_MAX_RESUMO;
  if (dia === null || !Number.isInteger(dia) || dia < 1 || dia > max) {
    return tipo === 'semanal_filial'
      ? 'Dia da semana inválido: use 1 (segunda) a 7 (domingo).'
      : `Dia do mês inválido: use 1 a ${DIA_MES_MAX_RESUMO}.`;
  }
  return null;
}

const DIAS_SEMANA = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

/** "Toda segunda às 08:00", "Todo dia 1 às 08:00", "Todo dia às 07:00". */
export function descreverAgendaResumo(agenda: AgendaResumo): string {
  if (agenda.tipo === 'diario_bloqueios') return `Todo dia às ${agenda.horario}`;
  if (agenda.tipo === 'mensal_diretoria') return `Todo dia ${agenda.dia} às ${agenda.horario}`;
  const nome = DIAS_SEMANA[(agenda.dia ?? 1) - 1] ?? 'segunda';
  const todo = nome === 'sábado' || nome === 'domingo' ? 'Todo' : 'Toda';
  return `${todo} ${nome} às ${agenda.horario}`;
}

/** Campos UTC deste Date = relógio de Cuiabá. */
const relogio = (d: Date) => new Date(d.getTime() + FUSO_CUIABA_MS);
/** Instante de uma data e hora do relógio de Cuiabá. */
const instante = (ano: number, mes: number, dia: number, minutos: number) =>
  new Date(Date.UTC(ano, mes, dia) + minutos * MINUTO_MS - FUSO_CUIABA_MS);

const minutosDe = (horario: string) => {
  const [h, m] = horario.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/** O agendamento mais recente que já chegou (<= `agora`). */
export function ultimoAgendamentoResumo(agenda: AgendaResumo, agora: Date): Date {
  const local = relogio(agora);
  const [ano, mes, hoje] = [local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()];
  const minutos = minutosDe(agenda.horario);
  const passou = (d: Date) => d.getTime() <= agora.getTime();

  if (agenda.tipo === 'mensal_diretoria') {
    const dia = agenda.dia ?? 1;
    const neste = instante(ano, mes, dia, minutos);
    return passou(neste) ? neste : instante(ano, mes - 1, dia, minutos);
  }
  let dia = hoje;
  if (agenda.tipo === 'semanal_filial') {
    const hojeIso = ((local.getUTCDay() + 6) % 7) + 1; // 1 = segunda
    dia = hoje - hojeIso + (agenda.dia ?? 1);
  }
  const passo = agenda.tipo === 'semanal_filial' ? 7 : 1;
  const candidato = instante(ano, mes, dia, minutos);
  return passou(candidato) ? candidato : instante(ano, mes, dia - passo, minutos);
}

export interface EstadoAssinaturaResumo extends AgendaResumo {
  ultimoEnvioEm: Date | null;
}

/**
 * O agendamento que deve sair agora, ou null. Sai se já chegou a hora, ainda está na janela
 * de envio e nada saiu depois dele (o mesmo período nunca sai duas vezes).
 */
export function resumoDevido(
  assinatura: EstadoAssinaturaResumo,
  agora: Date,
  janelaMs: number = JANELA_ENVIO_RESUMO_MS,
): Date | null {
  const agendado = ultimoAgendamentoResumo(assinatura, agora);
  if (agora.getTime() - agendado.getTime() >= janelaMs) return null;
  if (assinatura.ultimoEnvioEm && assinatura.ultimoEnvioEm.getTime() >= agendado.getTime()) {
    return null;
  }
  return agendado;
}

/** Intervalo de datas (AAAA-MM-DD, inclusivo) no relógio de Cuiabá. */
export interface IntervaloDatas {
  de: string;
  ate: string;
}

export interface PeriodoResumo {
  /** O que o resumo cobre. */
  periodo: IntervaloDatas;
  /** Com o que comparar (semana ou mês anterior); null no diário. */
  anterior: IntervaloDatas | null;
  /** Data do agendamento (AAAA-MM-DD): identifica o envio. */
  referencia: string;
}

const data = (ano: number, mes: number, dia: number) =>
  new Date(Date.UTC(ano, mes, dia)).toISOString().slice(0, 10);

/**
 * Período coberto por um envio: semanal = os 7 dias completos antes do agendamento (na
 * segunda, a semana de segunda a domingo) contra os 7 anteriores; mensal = o mês anterior ao
 * do agendamento contra o mês antes dele; diário = o dia anterior.
 */
export function periodoDoResumo(tipo: TipoResumo, agendado: Date): PeriodoResumo {
  const local = relogio(agendado);
  const [ano, mes, dia] = [local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()];
  const referencia = data(ano, mes, dia);
  if (tipo === 'mensal_diretoria') {
    return {
      periodo: { de: data(ano, mes - 1, 1), ate: data(ano, mes, 0) },
      anterior: { de: data(ano, mes - 2, 1), ate: data(ano, mes - 1, 0) },
      referencia,
    };
  }
  if (tipo === 'semanal_filial') {
    return {
      periodo: { de: data(ano, mes, dia - 7), ate: data(ano, mes, dia - 1) },
      anterior: { de: data(ano, mes, dia - 14), ate: data(ano, mes, dia - 8) },
      referencia,
    };
  }
  const ontem = data(ano, mes, dia - 1);
  return { periodo: { de: ontem, ate: ontem }, anterior: null, referencia };
}

/** `id_evento` do envio para o agente (um por pessoa, tipo e agendamento). */
export const idEventoResumo = (tipo: TipoResumo, usuarioId: string, referencia: string) =>
  `resumo:${tipo}:${usuarioId}:${referencia}`;
