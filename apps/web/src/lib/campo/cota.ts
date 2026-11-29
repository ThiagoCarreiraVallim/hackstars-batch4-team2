// Cota de combustível do mês no Início do /campo: do veículo (gasto do mês + saldo do cartão
// no Prime) e da pessoa (abastecimentos aprovados dela em todos os veículos).
import type { AbastecimentoCampo, CampoApi, CotaPessoaCampo, VeiculoCampo } from './api';

const FUSO_MT_MS = -4 * 3_600_000;

/** 1º dia do mês e hoje (AAAA-MM-DD) em Cuiabá. */
export function periodoDoMes(agora: Date): { desde: string; ate: string } {
  const local = new Date(agora.getTime() + FUSO_MT_MS).toISOString().slice(0, 10);
  return { desde: `${local.slice(0, 8)}01`, ate: local };
}

export interface Gasto {
  litros: number;
  reais: number;
}

export function somar(abastecimentos: AbastecimentoCampo[]): Gasto {
  return abastecimentos.reduce(
    (t, a) => ({ litros: t.litros + a.litros, reais: t.reais + a.valor }),
    { litros: 0, reais: 0 },
  );
}

/** Diferença entre o maior e o menor km dos abastecimentos do mês (null sem 2 leituras). */
export function kmNoMes(abastecimentos: AbastecimentoCampo[]): number | null {
  const kms = abastecimentos.map((a) => a.km).filter((k): k is number => k !== null);
  if (kms.length < 2) return null;
  return Math.max(...kms) - Math.min(...kms);
}

export type FaixaCota = { rotulo: string; tom: 'ok' | 'atencao' | 'critico' };

/** < 85 % dentro; 85–100 % quase no limite; > 100 % acima. */
export function faixaCota(percentual: number): FaixaCota {
  if (percentual > 100) return { rotulo: 'Acima da cota', tom: 'critico' };
  if (percentual >= 85) return { rotulo: 'Quase no limite', tom: 'atencao' };
  return { rotulo: 'Dentro da cota', tom: 'ok' };
}

export interface SaldoCartao {
  usado: number;
  contratado: number;
  percentual: number;
  faixa: FaixaCota;
}

/** Saldo do ciclo do Prime; null quando o Prime não informa. */
export function saldoCartao(prime: VeiculoCampo['prime']): SaldoCartao | null {
  if (!prime || prime.saldoContratado === null || prime.saldoRestante === null) return null;
  if (prime.saldoContratado <= 0) return null;
  const usado = Math.max(0, prime.saldoContratado - prime.saldoRestante);
  const percentual = (usado / prime.saldoContratado) * 100;
  return { usado, contratado: prime.saldoContratado, percentual, faixa: faixaCota(percentual) };
}

/** Limite mensal da pessoa, em litros (cadastro de cota da gestão); null = sem limite. */
export function limiteDaPessoa(cota: CotaPessoaCampo | null): number | null {
  return cota?.cotaLitrosMes ?? null;
}

export interface CotaDoMes {
  veiculo: { gasto: Gasto; saldo: SaldoCartao | null; atualizadoEm: Date | null };
  pessoa: { gasto: Gasto; limiteLitros: number | null; faixa: FaixaCota | null };
  kmNoMes: number | null;
  simulado: boolean;
}

export async function carregarCota(
  api: Pick<CampoApi, 'veiculo' | 'abastecimentos' | 'cotaPessoa'>,
  { veiculoId, condutorId, agora }: { veiculoId: string; condutorId: string; agora: Date },
): Promise<CotaDoMes> {
  const periodo = periodoDoMes(agora);
  const [veiculo, doVeiculo, daPessoa, cota] = await Promise.all([
    api.veiculo(veiculoId),
    api.abastecimentos({ veiculo_id: veiculoId, status: 'aprovado', ...periodo }),
    api.abastecimentos({ condutor_id: condutorId, status: 'aprovado', ...periodo }),
    api.cotaPessoa(condutorId).catch(() => null),
  ]);
  const gastoPessoa = somar(daPessoa);
  const limite = limiteDaPessoa(cota);
  return {
    veiculo: {
      gasto: somar(doVeiculo),
      saldo: saldoCartao(veiculo.prime),
      atualizadoEm: veiculo.prime?.atualizadoEm ?? null,
    },
    pessoa: {
      gasto: gastoPessoa,
      limiteLitros: limite,
      faixa: limite ? faixaCota((gastoPessoa.litros / limite) * 100) : null,
    },
    kmNoMes: kmNoMes(doVeiculo),
    simulado: veiculo.simulado || doVeiculo.some((a) => a.simulado),
  };
}
