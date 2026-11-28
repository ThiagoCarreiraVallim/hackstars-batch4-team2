import { describe, expect, it } from 'vitest';
import { normalizarTelefoneE164, variantesTelefone, variantesTelefoneE164 } from './telefone';

describe('normalizarTelefoneE164', () => {
  it('com DDI, com máscara, sem DDI (Brasil) e com 00', () => {
    expect(normalizarTelefoneE164('5566999990001')).toBe('+5566999990001');
    expect(normalizarTelefoneE164('+55 (66) 99999-0001')).toBe('+5566999990001');
    expect(normalizarTelefoneE164('66999990001')).toBe('+5566999990001');
    expect(normalizarTelefoneE164('6633334444')).toBe('+556633334444');
    expect(normalizarTelefoneE164('0014155550100')).toBe('+14155550100');
  });

  it('inválido vira null', () => {
    expect(normalizarTelefoneE164('12')).toBeNull();
    expect(normalizarTelefoneE164('')).toBeNull();
    expect(normalizarTelefoneE164('1234567890123456')).toBeNull();
    expect(normalizarTelefoneE164('06699990001')).toBeNull();
  });
});

describe('variantesTelefone', () => {
  it('com e sem o nono dígito (Brasil)', () => {
    expect(variantesTelefone('+55 66 99999-0001').sort()).toEqual([
      '556699990001',
      '5566999990001',
    ]);
    expect(variantesTelefone('556699990001').sort()).toEqual(['556699990001', '5566999990001']);
  });

  it('número de fora ou fixo fica como está', () => {
    expect(variantesTelefone('14155550100')).toEqual(['14155550100']);
    expect(variantesTelefone('5566345678901')).toEqual(['5566345678901']);
  });

  it('em E.164', () => {
    expect(variantesTelefoneE164('556699990001').sort()).toEqual([
      '+556699990001',
      '+5566999990001',
    ]);
    expect(variantesTelefoneE164('12')).toEqual([]);
  });
});
