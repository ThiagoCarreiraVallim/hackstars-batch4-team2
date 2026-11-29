import { describe, expect, it } from 'vitest';
import { cotaDaPessoa, cotaDoVeiculo, intervaloDoMes, mesCuiaba } from './cota-combustivel';

describe('mesCuiaba', () => {
  it('usa UTC-4: 01/12 03:30 UTC ainda é novembro em Cuiabá', () => {
    expect(mesCuiaba(new Date('2026-12-01T03:30:00Z'))).toBe('2026-11');
    expect(mesCuiaba(new Date('2026-12-01T04:00:00Z'))).toBe('2026-12');
  });
});

describe('intervaloDoMes', () => {
  it('do dia 1 às 00:00 −04:00 ao dia 1 seguinte', () => {
    expect(intervaloDoMes('2026-11')).toEqual({
      inicio: new Date('2026-11-01T04:00:00Z'),
      fim: new Date('2026-12-01T04:00:00Z'),
    });
    expect(intervaloDoMes('2026-12').fim).toEqual(new Date('2027-01-01T04:00:00Z'));
  });

  it('rejeita formato inválido', () => {
    expect(() => intervaloDoMes('2026-13')).toThrow('Mês inválido');
    expect(() => intervaloDoMes('11/2026')).toThrow();
  });
});

describe('cotaDaPessoa', () => {
  it('sem cota', () => {
    expect(cotaDaPessoa({ cotaLitrosMes: null, consumidoLitros: 10 })).toEqual({
      cotaLitros: null,
      consumidoLitros: 10,
      restanteLitros: null,
      percentualUsado: null,
      situacao: 'sem_cota',
    });
  });

  it('ok abaixo de 80 %', () => {
    expect(cotaDaPessoa({ cotaLitrosMes: 120, consumidoLitros: 85.4 })).toEqual({
      cotaLitros: 120,
      consumidoLitros: 85.4,
      restanteLitros: 34.6,
      percentualUsado: 71.2,
      situacao: 'ok',
    });
  });

  it('atenção a partir de 80 %', () => {
    expect(cotaDaPessoa({ cotaLitrosMes: 100, consumidoLitros: 80 }).situacao).toBe('atencao');
  });

  it('esgotada com restante ≤ 0, sem restante negativo', () => {
    const c = cotaDaPessoa({ cotaLitrosMes: 100, consumidoLitros: 130 });
    expect(c.situacao).toBe('esgotada');
    expect(c.restanteLitros).toBe(0);
    expect(c.percentualUsado).toBe(130);
  });
});

describe('cotaDoVeiculo', () => {
  it('sem dado', () => {
    expect(cotaDoVeiculo({ saldoContratado: null, saldoRestante: null }).situacao).toBe('sem_dado');
    expect(cotaDoVeiculo({ saldoContratado: 500, saldoRestante: null }).situacao).toBe('sem_dado');
  });

  it('contratado 0 = sem limite', () => {
    expect(cotaDoVeiculo({ saldoContratado: 0, saldoRestante: 0 })).toMatchObject({
      semLimite: true,
      situacao: 'sem_limite',
    });
  });

  it('ok, atenção e esgotada', () => {
    expect(cotaDoVeiculo({ saldoContratado: 1200, saldoRestante: 430 })).toEqual({
      semLimite: false,
      contratado: 1200,
      restante: 430,
      percentualUsado: 64.2,
      situacao: 'ok',
    });
    expect(cotaDoVeiculo({ saldoContratado: 1000, saldoRestante: 200 }).situacao).toBe('atencao');
    const esgotada = cotaDoVeiculo({ saldoContratado: 1000, saldoRestante: -5 });
    expect(esgotada.situacao).toBe('esgotada');
    expect(esgotada.restante).toBe(0);
  });
});
