import { describe, expect, it } from 'vitest';
import { INTERVALO_REVISAO_PADRAO_KM, kmPorDia, preverRevisao } from './revisao-estimada';

const AGORA = new Date('2026-11-28T12:00:00Z');
const diasAtras = (n: number) => new Date(AGORA.getTime() - n * 24 * 60 * 60 * 1000);

describe('kmPorDia', () => {
  it('sem leitura ou com 1 leitura = null', () => {
    expect(kmPorDia([], AGORA)).toBeNull();
    expect(kmPorDia([{ em: diasAtras(10), km: 10_000 }], AGORA)).toBeNull();
  });

  it('média entre a primeira e a última leitura da janela', () => {
    const leituras = [
      { em: diasAtras(30), km: 10_000 },
      { em: diasAtras(20), km: 10_500 },
      { em: diasAtras(0), km: 11_200 },
    ];
    expect(kmPorDia(leituras, AGORA)).toBe(40);
  });

  it('ignora leituras fora da janela de 90 dias', () => {
    const leituras = [
      { em: diasAtras(120), km: 1_000 },
      { em: diasAtras(20), km: 10_000 },
      { em: diasAtras(10), km: 10_500 },
    ];
    expect(kmPorDia(leituras, AGORA)).toBe(50);
    expect(kmPorDia(leituras, AGORA, 200)).toBeCloseTo(86.4, 1);
  });

  it('hodômetro voltando: a leitura menor é descartada', () => {
    const leituras = [
      { em: diasAtras(20), km: 10_000 },
      { em: diasAtras(15), km: 9_000 },
      { em: diasAtras(10), km: 10_000 },
      { em: diasAtras(0), km: 11_000 },
    ];
    expect(kmPorDia(leituras, AGORA)).toBe(50);
    // só a 1ª sobra válida
    expect(
      kmPorDia(
        [
          { em: diasAtras(20), km: 10_000 },
          { em: diasAtras(10), km: 9_000 },
        ],
        AGORA,
      ),
    ).toBeNull();
  });

  it('menos de 7 dias entre a primeira e a última = null', () => {
    const leituras = [
      { em: diasAtras(6), km: 10_000 },
      { em: diasAtras(0), km: 10_600 },
    ];
    expect(kmPorDia(leituras, AGORA)).toBeNull();
  });
});

describe('preverRevisao', () => {
  it('sem revisão programada: próximo múltiplo do intervalo padrão (10.000 km)', () => {
    const r = preverRevisao({ kmAtual: 18_240, kmPorDia: 40, hoje: AGORA });
    expect(r).toEqual({
      kmAlvo: 20_000,
      faltaKm: 1_760,
      dias: 44,
      dataEstimada: new Date(AGORA.getTime() + 44 * 24 * 60 * 60 * 1000),
      base: 'intervalo',
      estimado: true,
    });
    expect(INTERVALO_REVISAO_PADRAO_KM).toBe(10_000);
  });

  it('km exatamente no múltiplo: o alvo é o próximo', () => {
    expect(preverRevisao({ kmAtual: 20_000, kmPorDia: null, hoje: AGORA }).kmAlvo).toBe(30_000);
    expect(preverRevisao({ kmAtual: 0, kmPorDia: null, hoje: AGORA }).kmAlvo).toBe(10_000);
  });

  it('sem km/dia: sem dias e sem data', () => {
    const r = preverRevisao({ kmAtual: 5_000, kmPorDia: null, hoje: AGORA });
    expect(r).toMatchObject({ kmAlvo: 10_000, faltaKm: 5_000, dias: null, dataEstimada: null });
  });

  it('intervalo customizado do modelo', () => {
    const r = preverRevisao({ kmAtual: 12_000, intervaloKm: 5_000, kmPorDia: 100, hoje: AGORA });
    expect(r).toMatchObject({ kmAlvo: 15_000, faltaKm: 3_000, dias: 30, base: 'intervalo' });
  });

  it('revisão programada vale sobre o intervalo; passada = falta 0', () => {
    const r = preverRevisao({ kmAtual: 12_000, kmPorDia: 50, kmProgramado: 12_500, hoje: AGORA });
    expect(r).toMatchObject({ kmAlvo: 12_500, faltaKm: 500, dias: 10, base: 'programada' });
    const passada = preverRevisao({
      kmAtual: 13_000,
      kmPorDia: 50,
      kmProgramado: 12_500,
      hoje: AGORA,
    });
    expect(passada).toMatchObject({ faltaKm: 0, dias: 0, base: 'programada' });
    expect(passada.dataEstimada).toEqual(AGORA);
    expect(preverRevisao({ kmAtual: 1, kmPorDia: 10, kmProgramado: null, hoje: AGORA }).base).toBe(
      'intervalo',
    );
  });
});
