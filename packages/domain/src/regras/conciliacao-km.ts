// F06: conciliação de km abastecido (Prime) × rastreado (Mobi7/SigaSul) × faturado (OS).

export const TOLERANCIA_PADRAO_PCT = 10;

export type Comparacao =
  'abastecido_x_rastreado' | 'faturado_x_rastreado' | 'abastecido_x_faturado';

export interface Desvio {
  comparacao: Comparacao;
  /** a − b, em km. */
  diferencaKm: number;
  /** |a − b| / b, em %, 1 casa decimal. */
  diferencaPct: number;
  acimaDaTolerancia: boolean;
}

export interface ResultadoConciliacao {
  status: 'ok' | 'divergente' | 'dados_insuficientes';
  desvios: Desvio[];
}

/** Km percorrido segundo o hodômetro informado nos abastecimentos (maior − menor leitura). */
export function kmPorHodometro(leituras: number[]): number | null {
  if (leituras.length < 2) return null;
  return Math.max(...leituras) - Math.min(...leituras);
}

function comparar(comparacao: Comparacao, a: number, b: number, toleranciaPct: number): Desvio {
  const diferencaKm = a - b;
  const pct = b === 0 ? (a === 0 ? 0 : 100) : (Math.abs(diferencaKm) / b) * 100;
  const diferencaPct = Math.round(pct * 10) / 10;
  return { comparacao, diferencaKm, diferencaPct, acimaDaTolerancia: diferencaPct > toleranciaPct };
}

export function conciliarKm(entrada: {
  kmAbastecido: number | null;
  kmRastreado: number | null;
  kmFaturado: number | null;
  toleranciaPct?: number;
}): ResultadoConciliacao {
  const { kmAbastecido, kmRastreado, kmFaturado, toleranciaPct = TOLERANCIA_PADRAO_PCT } = entrada;
  const desvios: Desvio[] = [];

  if (kmAbastecido !== null && kmRastreado !== null) {
    desvios.push(comparar('abastecido_x_rastreado', kmAbastecido, kmRastreado, toleranciaPct));
  }
  if (kmFaturado !== null && kmRastreado !== null) {
    desvios.push(comparar('faturado_x_rastreado', kmFaturado, kmRastreado, toleranciaPct));
  }
  if (kmAbastecido !== null && kmFaturado !== null && kmRastreado === null) {
    desvios.push(comparar('abastecido_x_faturado', kmAbastecido, kmFaturado, toleranciaPct));
  }

  if (desvios.length === 0) return { status: 'dados_insuficientes', desvios };
  return {
    status: desvios.some((d) => d.acimaDaTolerancia) ? 'divergente' : 'ok',
    desvios,
  };
}
