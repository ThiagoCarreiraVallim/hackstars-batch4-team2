import { describe, expect, it } from 'vitest';
import { mascararCnh, mascararCpf, somenteDigitos, validarCpf } from './lgpd';

describe('LGPD (R1)', () => {
  it('extrai só dígitos', () => {
    expect(somenteDigitos('529.982.247-25')).toBe('52998224725');
  });

  it('valida dígitos verificadores do CPF', () => {
    expect(validarCpf('529.982.247-25')).toBe(true);
    expect(validarCpf('529.982.247-26')).toBe(false);
    expect(validarCpf('111.111.111-11')).toBe(false);
    expect(validarCpf('123')).toBe(false);
  });

  it('mascara CPF mantendo só o miolo', () => {
    expect(mascararCpf('529.982.247-25')).toBe('***.982.247-**');
    expect(mascararCpf('52998224725')).toBe('***.982.247-**');
  });

  it('mascara CPF malformado por completo', () => {
    expect(mascararCpf('12345')).toBe('***.***.***-**');
  });

  it('mascara CNH deixando os 4 últimos dígitos', () => {
    expect(mascararCnh('12345678901')).toBe('*******8901');
    expect(mascararCnh('123')).toBe('***********');
  });
});
