import { describe, expect, it } from 'vitest';
import {
  completarCnpj,
  completarCpf,
  completarRenavam,
  validarCnpj,
  validarRenavam,
} from './documentos';
import { validarCpf } from './lgpd';

describe('dígitos verificadores', () => {
  it('completarCpf gera CPF válido', () => {
    // exemplo clássico de documentação (não é de pessoa real)
    expect(completarCpf('123456789')).toBe('12345678909');
    for (const base of ['000000001', '987654321', '529982247']) {
      expect(validarCpf(completarCpf(base))).toBe(true);
    }
    expect(() => completarCpf('123')).toThrow();
  });

  it('completarCnpj e validarCnpj', () => {
    const cnpj = completarCnpj('112223330001');
    expect(cnpj).toBe('11222333000181');
    expect(validarCnpj('11.222.333/0001-81')).toBe(true);
    expect(validarCnpj('11.222.333/0001-82')).toBe(false);
    expect(validarCnpj('00000000000000')).toBe(false);
    expect(validarCnpj('123')).toBe(false);
    expect(() => completarCnpj('1')).toThrow();
  });

  it('completarRenavam e validarRenavam (aceita 9 ou 10 dígitos com zeros à esquerda)', () => {
    const r = completarRenavam('0123456789');
    expect(r).toHaveLength(11);
    expect(validarRenavam(r)).toBe(true);
    expect(validarRenavam(r.slice(1))).toBe(true);
    expect(validarRenavam(`${r.slice(0, 10)}${(Number(r[10]) + 1) % 10}`)).toBe(false);
    expect(() => completarRenavam('12')).toThrow();
  });
});
