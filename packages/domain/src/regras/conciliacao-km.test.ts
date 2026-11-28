import { describe, expect, it } from 'vitest';
import { conciliarKm, kmPorHodometro } from './conciliacao-km';

describe('F06 · conciliação de km', () => {
  it('calcula km pelo hodômetro dos abastecimentos', () => {
    expect(kmPorHodometro([10_500, 10_000, 11_200])).toBe(1_200);
    expect(kmPorHodometro([10_000])).toBeNull();
  });

  it('fica ok dentro da tolerância', () => {
    const r = conciliarKm({ kmAbastecido: 1_050, kmRastreado: 1_000, kmFaturado: 980 });
    expect(r.status).toBe('ok');
    expect(r.desvios).toEqual([
      {
        comparacao: 'abastecido_x_rastreado',
        diferencaKm: 50,
        diferencaPct: 5,
        acimaDaTolerancia: false,
      },
      {
        comparacao: 'faturado_x_rastreado',
        diferencaKm: -20,
        diferencaPct: 2,
        acimaDaTolerancia: false,
      },
    ]);
  });

  it('marca divergência acima da tolerância', () => {
    const r = conciliarKm({
      kmAbastecido: 1_300,
      kmRastreado: 1_000,
      kmFaturado: null,
      toleranciaPct: 10,
    });
    expect(r.status).toBe('divergente');
    expect(r.desvios[0]).toMatchObject({
      diferencaKm: 300,
      diferencaPct: 30,
      acimaDaTolerancia: true,
    });
  });

  it('sem rastreador, compara abastecido × faturado', () => {
    const r = conciliarKm({ kmAbastecido: 500, kmRastreado: null, kmFaturado: 400 });
    expect(r.desvios).toEqual([
      {
        comparacao: 'abastecido_x_faturado',
        diferencaKm: 100,
        diferencaPct: 25,
        acimaDaTolerancia: true,
      },
    ]);
  });

  it('trata base zero sem dividir por zero', () => {
    expect(conciliarKm({ kmAbastecido: 0, kmRastreado: 0, kmFaturado: null }).status).toBe('ok');
    expect(
      conciliarKm({ kmAbastecido: 50, kmRastreado: 0, kmFaturado: null }).desvios[0]?.diferencaPct,
    ).toBe(100);
  });

  it('sem pares comparáveis retorna dados_insuficientes', () => {
    expect(conciliarKm({ kmAbastecido: 100, kmRastreado: null, kmFaturado: null })).toEqual({
      status: 'dados_insuficientes',
      desvios: [],
    });
  });
});
