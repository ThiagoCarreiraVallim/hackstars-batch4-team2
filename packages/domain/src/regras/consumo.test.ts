import { describe, expect, it } from 'vitest';
import { calcularConsumo, type AbastecimentoConsumo } from './consumo';

const ab = (
  dia: number,
  km: number | null,
  litros: number,
  valor = litros * 6,
  status: AbastecimentoConsumo['status'] = 'aprovado',
): AbastecimentoConsumo => ({
  ocorridoEm: new Date(Date.UTC(2026, 10, dia, 12)),
  km,
  litros,
  valor,
  status,
});

describe('calcularConsumo', () => {
  it('tanque cheio: km entre o 1º e o último ÷ litros depois do 1º', () => {
    const c = calcularConsumo([
      ab(10, 1_400, 40, 240),
      ab(1, 1_000, 50, 300),
      ab(5, 1_200, 20, 120),
    ]);
    // (1400 - 1000) / (20 + 40) = 6,67 km/l; R$ 360 / 400 km = 0,9
    expect(c).toMatchObject({
      abastecimentos: 3,
      recusados: 0,
      litros: 110,
      valor: 660,
      kmRodado: 400,
      kmPorLitro: 6.67,
      custoPorKm: 0.9,
      foraDaFaixa: null,
    });
    expect(c.motivo).toBe('Consumo de 6.67 km/l em 400 km.');
  });

  it('recusado não entra em totais nem em consumo', () => {
    const c = calcularConsumo([
      ab(1, 1_000, 50),
      ab(2, 1_100, 90, 0, 'recusado'),
      ab(3, 1_500, 50),
    ]);
    expect(c).toMatchObject({ abastecimentos: 2, recusados: 1, litros: 100, kmPorLitro: 10 });
  });

  it('marca hodômetro que volta e abastecimento sem km', () => {
    const c = calcularConsumo([
      ab(1, 1_000, 40),
      ab(2, 900, 30),
      ab(3, null, 10),
      ab(4, 1_300, 30),
    ]);
    expect(c.anomalias.map((a) => a.tipo)).toEqual(['hodometro_volta', 'sem_km']);
    expect(c.anomalias[0]).toMatchObject({ km: 900, kmAnterior: 1_000 });
    expect(c.kmPorLitro).toBe(10);
  });

  it('compara com a faixa da regra', () => {
    const dentro = calcularConsumo([ab(1, 1_000, 40), ab(2, 1_400, 40)], { min: 8, max: 12 });
    expect(dentro.foraDaFaixa).toBe(false);
    const fora = calcularConsumo([ab(1, 1_000, 40), ab(2, 1_100, 40)], { min: 8, max: 12 });
    expect(fora.foraDaFaixa).toBe(true);
    expect(fora.motivo).toBe('Consumo de 2.5 km/l fora da faixa de 8 a 12 km/l.');
  });

  it('sem dois km não calcula', () => {
    const c = calcularConsumo([ab(1, 1_000, 40), ab(2, null, 40)]);
    expect(c).toMatchObject({ kmRodado: null, kmPorLitro: null, custoPorKm: null, litros: 80 });
    expect(calcularConsumo([]).abastecimentos).toBe(0);
  });

  it('km parado não gera custo por km', () => {
    expect(calcularConsumo([ab(1, 1_000, 40), ab(2, 1_000, 10)]).custoPorKm).toBeNull();
  });
});
