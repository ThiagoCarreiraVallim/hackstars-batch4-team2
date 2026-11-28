// F06/F14: consumo km/l de um veículo pelo método do tanque cheio. O km rodado entre o
// primeiro e o último abastecimento com hodômetro é dividido pelos litros abastecidos depois
// do primeiro (os litros do primeiro encheram o tanque que já vinha rodando antes).
// Abastecimento recusado pelo Prime não entra em totais nem em consumo.

export interface AbastecimentoConsumo {
  ocorridoEm: Date;
  litros: number;
  valor: number;
  km: number | null;
  status: 'aprovado' | 'recusado';
}

export interface FaixaConsumo {
  min: number;
  max: number;
}

export type AnomaliaConsumo =
  | { tipo: 'hodometro_volta'; ocorridoEm: Date; km: number; kmAnterior: number; motivo: string }
  | { tipo: 'sem_km'; ocorridoEm: Date; motivo: string };

export interface Consumo {
  abastecimentos: number;
  recusados: number;
  litros: number;
  valor: number;
  /** Null sem dois abastecimentos com hodômetro. */
  kmRodado: number | null;
  kmPorLitro: number | null;
  custoPorKm: number | null;
  /** Null sem faixa ou sem km/l calculado. */
  foraDaFaixa: boolean | null;
  anomalias: AnomaliaConsumo[];
  motivo: string;
}

const arred = (n: number, casas = 2) => Math.round(n * 10 ** casas) / 10 ** casas;

export function calcularConsumo(
  lista: readonly AbastecimentoConsumo[],
  faixa?: FaixaConsumo | null,
): Consumo {
  const ordenados = [...lista].sort((a, b) => a.ocorridoEm.getTime() - b.ocorridoEm.getTime());
  const aprovados = ordenados.filter((a) => a.status === 'aprovado');
  const anomalias: AnomaliaConsumo[] = [];

  // só leituras de hodômetro que andam para frente entram na conta
  const comKm: (AbastecimentoConsumo & { km: number })[] = [];
  for (const a of aprovados) {
    if (a.km === null) {
      anomalias.push({ tipo: 'sem_km', ocorridoEm: a.ocorridoEm, motivo: 'Abastecimento sem km.' });
      continue;
    }
    const anterior = comKm.at(-1);
    if (anterior && a.km < anterior.km) {
      anomalias.push({
        tipo: 'hodometro_volta',
        ocorridoEm: a.ocorridoEm,
        km: a.km,
        kmAnterior: anterior.km,
        motivo: `Hodômetro voltou de ${anterior.km} para ${a.km} km.`,
      });
      continue;
    }
    comKm.push({ ...a, km: a.km });
  }

  const litros = arred(aprovados.reduce((s, a) => s + a.litros, 0));
  const valor = arred(aprovados.reduce((s, a) => s + a.valor, 0));
  const base = {
    abastecimentos: aprovados.length,
    recusados: ordenados.length - aprovados.length,
    litros,
    valor,
    anomalias,
  };

  const primeiro = comKm[0];
  const ultimo = comKm.at(-1);
  const depois = comKm.slice(1);
  const litrosDepois = depois.reduce((s, a) => s + a.litros, 0);
  if (!primeiro || !ultimo || depois.length === 0 || litrosDepois <= 0) {
    return {
      ...base,
      kmRodado: null,
      kmPorLitro: null,
      custoPorKm: null,
      foraDaFaixa: null,
      motivo: 'São necessários dois abastecimentos com km para calcular o consumo.',
    };
  }

  const kmRodado = ultimo.km - primeiro.km;
  const kmPorLitro = arred(kmRodado / litrosDepois);
  const valorDepois = depois.reduce((s, a) => s + a.valor, 0);
  const custoPorKm = kmRodado > 0 ? arred(valorDepois / kmRodado) : null;
  const foraDaFaixa = faixa ? kmPorLitro < faixa.min || kmPorLitro > faixa.max : null;
  const motivo = foraDaFaixa
    ? `Consumo de ${kmPorLitro} km/l fora da faixa de ${faixa!.min} a ${faixa!.max} km/l.`
    : `Consumo de ${kmPorLitro} km/l em ${kmRodado} km.`;
  return { ...base, kmRodado, kmPorLitro, custoPorKm, foraDaFaixa, motivo };
}
