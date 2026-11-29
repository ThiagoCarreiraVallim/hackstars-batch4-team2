import { describe, expect, it } from 'vitest';
import { formatarCompacto, formatarDecimal, formatarInteiro, fracao, variacao } from './formato';

describe('formato do painel', () => {
  it('compacto como fmtK', () => {
    expect(formatarCompacto(1_234_567)).toBe('R$ 1,23 mi');
    expect(formatarCompacto(123_456)).toBe('R$ 123 mil');
    expect(formatarCompacto(9_999.5)).toBe('R$ 9.999,50');
    expect(formatarInteiro(12345)).toBe('12.345');
    expect(formatarDecimal(2.25)).toBe('2,3');
  });

  it('variação: alta em vermelho, queda em verde, sem anterior', () => {
    expect(variacao(112, 100)).toMatchObject({ texto: '▲ +12 %', tom: 'critico' });
    expect(variacao(112, 100).delta).toMatchObject({
      valor: '+12 %',
      direcao: 'sobe',
      tom: 'critico',
    });
    expect(variacao(92, 100)).toMatchObject({ texto: '▼ −8 %', tom: 'ok' });
    expect(variacao(100, 100)).toMatchObject({ texto: '= 0 %', tom: 'neutro' });
    expect(variacao(10, 0)).toEqual({ texto: 'sem período anterior', tom: 'neutro', delta: null });
    expect(fracao(1, 4)).toBe(0.25);
    expect(fracao(1, 0)).toBe(0);
  });
});
