import { describe, expect, it } from 'vitest';
import { formasDaPlaca, normalizarPlaca, placaMercosul, placaValida } from './placa';

describe('placa', () => {
  it('normaliza hífen, espaços e caixa', () => {
    expect(normalizarPlaca(' abc-1d23 ')).toBe('ABC1D23');
  });

  it('aceita Mercosul e modelo antigo', () => {
    expect(placaValida('ABC1D23')).toBe(true);
    expect(placaValida('abc-1234')).toBe(true);
  });

  it('rejeita formatos inválidos', () => {
    expect(placaValida('AB12345')).toBe(false);
    expect(placaValida('ABC12D3')).toBe(false);
    expect(placaValida('')).toBe(false);
  });

  it('converte o modelo antigo para o Mercosul (2º dígito vira letra)', () => {
    expect(placaMercosul('abc-1234')).toBe('ABC1C34');
    expect(placaMercosul('ZZA1000')).toBe('ZZA1A00');
    expect(placaMercosul('ZZA1900')).toBe('ZZA1J00');
    expect(placaMercosul('ABC1C34')).toBe('ABC1C34');
    expect(placaMercosul('xx')).toBe('XX');
  });

  it('formas equivalentes da placa nos dois sentidos', () => {
    expect(formasDaPlaca('ABC-1234')).toEqual(['ABC1234', 'ABC1C34']);
    expect(formasDaPlaca('abc1c34')).toEqual(['ABC1C34', 'ABC1234']);
    expect(formasDaPlaca('ABC1K34')).toEqual(['ABC1K34']);
  });
});
