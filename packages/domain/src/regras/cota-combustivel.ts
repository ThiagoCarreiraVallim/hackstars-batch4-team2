// Cota de combustível: por pessoa (litros no mês, cadastrada na gestão) e por veículo
// (saldo do cartão no Prime, em R$). Mês no fuso de Cuiabá (UTC-4 fixo, sem horário de verão).

const OFFSET_CUIABA_MS = 4 * 60 * 60 * 1000;
const LIMIAR_ATENCAO = 80;

export type SituacaoCotaPessoa = 'sem_cota' | 'ok' | 'atencao' | 'esgotada';
export type SituacaoCotaVeiculo = 'sem_dado' | 'sem_limite' | 'ok' | 'atencao' | 'esgotada';

/** `AAAA-MM` do instante no fuso de Cuiabá. */
export function mesCuiaba(agora: Date): string {
  return new Date(agora.getTime() - OFFSET_CUIABA_MS).toISOString().slice(0, 7);
}

/** Do dia 1 às 00:00 (−04:00) até o dia 1 do mês seguinte às 00:00 (−04:00), exclusivo. */
export function intervaloDoMes(mes: string): { inicio: Date; fim: Date } {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mes);
  if (!m) throw new Error(`Mês inválido: ${mes}`);
  const ano = Number(m[1]);
  const indice = Number(m[2]) - 1;
  return {
    inicio: new Date(Date.UTC(ano, indice, 1) + OFFSET_CUIABA_MS),
    fim: new Date(Date.UTC(ano, indice + 1, 1) + OFFSET_CUIABA_MS),
  };
}

const arred = (n: number, casas = 2) => Math.round(n * 10 ** casas) / 10 ** casas;

function situacao(percentual: number, restante: number): 'ok' | 'atencao' | 'esgotada' {
  if (restante <= 0) return 'esgotada';
  return percentual >= LIMIAR_ATENCAO ? 'atencao' : 'ok';
}

export interface CotaPessoa {
  cotaLitros: number | null;
  consumidoLitros: number;
  restanteLitros: number | null;
  percentualUsado: number | null;
  situacao: SituacaoCotaPessoa;
}

export function cotaDaPessoa(entrada: {
  cotaLitrosMes: number | null;
  consumidoLitros: number;
}): CotaPessoa {
  const consumidoLitros = arred(entrada.consumidoLitros);
  const cota = entrada.cotaLitrosMes;
  if (cota === null || cota <= 0) {
    return {
      cotaLitros: null,
      consumidoLitros,
      restanteLitros: null,
      percentualUsado: null,
      situacao: 'sem_cota',
    };
  }
  const restante = Math.max(0, arred(cota - consumidoLitros));
  const percentual = arred((consumidoLitros / cota) * 100, 1);
  return {
    cotaLitros: cota,
    consumidoLitros,
    restanteLitros: restante,
    percentualUsado: percentual,
    situacao: situacao(percentual, restante),
  };
}

export interface CotaVeiculo {
  semLimite: boolean;
  contratado: number | null;
  restante: number | null;
  percentualUsado: number | null;
  situacao: SituacaoCotaVeiculo;
}

/** Contratado `0` = sem limite (regra do Prime); `null` = o Prime não informou. */
export function cotaDoVeiculo(entrada: {
  saldoContratado: number | null;
  saldoRestante: number | null;
}): CotaVeiculo {
  const { saldoContratado: contratado, saldoRestante } = entrada;
  if (contratado === null) {
    return {
      semLimite: false,
      contratado: null,
      restante: saldoRestante,
      percentualUsado: null,
      situacao: 'sem_dado',
    };
  }
  if (contratado === 0) {
    return {
      semLimite: true,
      contratado: 0,
      restante: saldoRestante,
      percentualUsado: null,
      situacao: 'sem_limite',
    };
  }
  if (saldoRestante === null) {
    return {
      semLimite: false,
      contratado,
      restante: null,
      percentualUsado: null,
      situacao: 'sem_dado',
    };
  }
  const restante = Math.max(0, saldoRestante);
  const percentual = arred(((contratado - restante) / contratado) * 100, 1);
  return {
    semLimite: false,
    contratado,
    restante,
    percentualUsado: percentual,
    situacao: situacao(percentual, restante),
  };
}
