import { describe, expect, it } from 'vitest';
import { formatarValor, somarSerie } from './formato';

// Intl usa espaço não separável entre "R$" e o número
const limpar = (s: string) => s.replace(/\s/g, ' ');

describe('formatarValor', () => {
  it('formata em pt-BR por nome de formato', () => {
    expect(formatarValor(1234.56)).toBe('1.234,6');
    expect(limpar(formatarValor(1234.56, 'moeda'))).toBe('R$ 1.235');
    expect(limpar(formatarValor(48200, 'moeda-compacta'))).toBe('R$ 48,2 mil');
    expect(formatarValor(0.253, 'percentual')).toBe('25%');
    expect(formatarValor(12000, 'km')).toBe('12.000 km');
    expect(formatarValor(40.5, 'litros')).toBe('40,5 L');
    expect(formatarValor(9.87, 'km-por-litro')).toBe('9,9 km/l');
  });

  it('aceita string numérica e trata vazio', () => {
    expect(formatarValor('10')).toBe('10');
    expect(formatarValor(null)).toBe('—');
    expect(formatarValor(undefined, 'moeda')).toBe('—');
    expect(formatarValor('')).toBe('—');
    expect(formatarValor('abc')).toBe('—');
  });
});

describe('somarSerie', () => {
  it('soma ignorando vazios', () => {
    expect(somarSerie([{ v: 1 }, { v: 2.5 }, { v: null }, { v: 'x' }], 'v')).toBe(3.5);
    expect(somarSerie([], 'v')).toBe(0);
  });
});
