import { describe, expect, it } from 'vitest';
import { normalizarPlaca, placaValida } from './placa';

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
});
