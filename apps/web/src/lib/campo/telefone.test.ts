import { describe, expect, it } from 'vitest';
import { mascararTelefone } from './telefone';

describe('mascararTelefone', () => {
  it('mostra DDD e os 4 últimos dígitos', () => {
    expect(mascararTelefone('+5565999990001')).toBe('(65) •••••-0001');
    expect(mascararTelefone('(65) 3333-0002')).toBe('(65) ••••-0002');
    expect(mascararTelefone('556533330002')).toBe('(65) ••••-0002');
  });
  it('valor curto vira máscara total', () => {
    expect(mascararTelefone('123')).toBe('(••) •••••-••••');
  });
});
