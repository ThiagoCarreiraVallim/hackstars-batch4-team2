import { describe, expect, it } from 'vitest';
import { filtrosEconomiaSchema, mesesEntre } from './economia.schema';

describe('filtrosEconomiaSchema', () => {
  it.each([
    ['2031-01', '2031-01', 1],
    ['2031-01', '2031-03', 3],
    ['2030-11', '2031-02', 4],
  ])('mesesEntre(%s, %s) = %i', (de, ate, n) => {
    expect(mesesEntre(de, ate)).toBe(n);
  });

  it('aceita até 24 meses e recusa 25', () => {
    expect(filtrosEconomiaSchema.safeParse({ de: '2030-01', ate: '2031-12' }).success).toBe(true);
    expect(filtrosEconomiaSchema.safeParse({ de: '2030-01', ate: '2032-01' }).success).toBe(false);
  });

  it('empresa vazia = sem filtro', () => {
    expect(
      filtrosEconomiaSchema.parse({ de: '2031-01', ate: '2031-01', empresa: '' }).empresa,
    ).toBe(undefined);
  });
});
