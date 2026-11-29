import { describe, expect, it } from 'vitest';
import { LimiteTentativas } from './limite-tentativas';

describe('LimiteTentativas', () => {
  it('bloqueia depois do máximo e libera na janela seguinte', () => {
    let t = 0;
    const limite = new LimiteTentativas(2, 1000, () => t);
    expect(limite.registrar('a')).toBe(true);
    expect(limite.registrar('a')).toBe(true);
    expect(limite.registrar('a')).toBe(false);
    expect(limite.registrar('b')).toBe(true);
    t = 1000;
    expect(limite.registrar('a')).toBe(true);
  });

  it('descarta janelas vencidas quando o mapa cresce', () => {
    let t = 0;
    const limite = new LimiteTentativas(1, 10, () => t);
    for (let i = 0; i < 10_000; i++) limite.registrar(`k${i}`);
    t = 20;
    expect(limite.registrar('nova')).toBe(true);
    expect(limite.registrar('k1')).toBe(true);
  });
});
