// F12/F17: vencimento de CNH, documento, prazo de multa e revisão por data. A data do
// vencimento é um dia do calendário (coluna `date`); "hoje" é o dia em Mato Grosso.

const DIA_MS = 24 * 60 * 60 * 1000;
/** Mato Grosso (America/Cuiaba) não tem horário de verão: UTC-4 o ano todo. */
const FUSO_MT_MS = -4 * 60 * 60 * 1000;

export const ANTECEDENCIA_PADRAO_DIAS = 30;

export type SituacaoVencimento = 'vencido' | 'vencendo' | 'em_dia' | 'sem_data';

export interface Vencimento {
  situacao: SituacaoVencimento;
  /** Dias até o vencimento (negativo = já venceu). Null quando não há data. */
  dias: number | null;
  motivo: string;
}

/** Dia do calendário (UTC 00:00) de `quando` no horário de Mato Grosso. */
export function diaEmMt(quando: Date): number {
  const local = new Date(quando.getTime() + FUSO_MT_MS);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
}

/** Dia do calendário de uma coluna `date` (o Postgres devolve 00:00 UTC). */
function diaDaData(data: Date): number {
  return Date.UTC(data.getUTCFullYear(), data.getUTCMonth(), data.getUTCDate());
}

/**
 * Situação de um vencimento: `vencido` se a data já passou, `vencendo` se cai em até
 * `antecedenciaDias` dias (inclusive hoje), `em_dia` se depois disso.
 */
export function situacaoVencimento(
  vencimento: Date | null | undefined,
  agora: Date,
  antecedenciaDias = ANTECEDENCIA_PADRAO_DIAS,
): Vencimento {
  if (!vencimento || Number.isNaN(vencimento.getTime())) {
    return { situacao: 'sem_data', dias: null, motivo: 'Sem data de vencimento.' };
  }
  const dias = Math.round((diaDaData(vencimento) - diaEmMt(agora)) / DIA_MS);
  if (dias < 0) {
    const n = -dias;
    return { situacao: 'vencido', dias, motivo: `Venceu há ${n} dia${n === 1 ? '' : 's'}.` };
  }
  if (dias <= antecedenciaDias) {
    const motivo = dias === 0 ? 'Vence hoje.' : `Vence em ${dias} dia${dias === 1 ? '' : 's'}.`;
    return { situacao: 'vencendo', dias, motivo };
  }
  return { situacao: 'em_dia', dias, motivo: `Vence em ${dias} dias.` };
}

export const ANTECEDENCIA_PADRAO_KM = 1000;

export interface VencimentoRevisao extends Vencimento {
  /** km que faltam (negativo = passou). Null sem km previsto. */
  kmRestante: number | null;
}

const GRAVIDADE: Record<SituacaoVencimento, number> = {
  vencido: 3,
  vencendo: 2,
  em_dia: 1,
  sem_data: 0,
};

/**
 * Revisão programada vence pelo que chegar primeiro: data ou km. A situação é a pior das
 * duas; sem data nem km previsto, `sem_data`.
 */
export function situacaoRevisao(
  revisao: { dataPrevista: Date | null; kmPrevisto: number | null; kmAtual: number },
  agora: Date,
  { diasAlerta = ANTECEDENCIA_PADRAO_DIAS, kmAlerta = ANTECEDENCIA_PADRAO_KM } = {},
): VencimentoRevisao {
  const porData = situacaoVencimento(revisao.dataPrevista, agora, diasAlerta);
  if (revisao.kmPrevisto === null) return { ...porData, kmRestante: null };
  const kmRestante = revisao.kmPrevisto - revisao.kmAtual;
  const porKm: Vencimento =
    kmRestante <= 0
      ? { situacao: 'vencido', dias: null, motivo: `Passou ${-kmRestante} km do previsto.` }
      : kmRestante <= kmAlerta
        ? { situacao: 'vencendo', dias: null, motivo: `Faltam ${kmRestante} km.` }
        : { situacao: 'em_dia', dias: null, motivo: `Faltam ${kmRestante} km.` };
  const pior = GRAVIDADE[porKm.situacao] > GRAVIDADE[porData.situacao] ? porKm : porData;
  const motivo =
    porData.situacao === 'sem_data' ? porKm.motivo : `${porData.motivo} ${porKm.motivo}`;
  return { situacao: pior.situacao, dias: porData.dias, motivo, kmRestante };
}

export type SituacaoCrlv = 'em_dia' | 'vence_em_breve' | 'vencido' | 'sem_documento';

/**
 * F01: situação do CRLV na ficha. `vence_em_breve` = vence no mês corrente ou no próximo
 * (calendário de Mato Grosso); `vencido` = a data já passou; sem data = `sem_documento`.
 */
export function situacaoCrlv(vencimento: Date | null | undefined, agora: Date): SituacaoCrlv {
  if (!vencimento || Number.isNaN(vencimento.getTime())) return 'sem_documento';
  const hoje = new Date(diaEmMt(agora));
  const dia = diaDaData(vencimento);
  if (dia < hoje.getTime()) return 'vencido';
  const limite = Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 2, 1);
  return dia < limite ? 'vence_em_breve' : 'em_dia';
}
