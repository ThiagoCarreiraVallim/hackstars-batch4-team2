import { describe, expect, it } from 'vitest';
import { formatarFracao, formatarMedida, formatarTotal, formatoGrafico } from './formato';

describe('formato da visão', () => {
  it('células: R$ pt-BR, litros com L e bloqueios inteiros', () => {
    expect(formatarMedida('gasto', 1234.5)).toBe('R$ 1.234,50');
    expect(formatarMedida('litros', 1234.56)).toBe('1.235 L');
    expect(formatarMedida('bloqueios', 7.4)).toBe('7');
  });

  it('total compacto com mil/mi', () => {
    expect(formatarTotal('gasto', 1_234_567)).toBe('R$ 1,2 mi');
    expect(formatarTotal('gasto', 48_300)).toBe('R$ 48 mil');
    expect(formatarTotal('gasto', 950)).toBe('R$ 950,00');
    expect(formatarTotal('litros', 12345.6)).toBe('12.346 L');
    expect(formatarTotal('bloqueios', 1)).toBe('1 bloqueio');
    expect(formatarTotal('bloqueios', 87)).toBe('87 bloqueios');
  });

  it('formato dos gráficos e fração', () => {
    expect(formatoGrafico('gasto')).toBe('moeda');
    expect(formatoGrafico('litros')).toBe('litros');
    expect(formatoGrafico('bloqueios')).toBe('numero');
    expect(formatarFracao(1, 3)).toBe('33 %');
    expect(formatarFracao(1, 0)).toBe('0 %');
  });
});
