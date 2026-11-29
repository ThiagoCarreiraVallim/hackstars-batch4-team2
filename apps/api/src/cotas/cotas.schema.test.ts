import { describe, expect, it } from 'vitest';
import { atualizarCotaSchema, consultaCotaSchema } from './cotas.schema';

describe('cotas.schema', () => {
  it('mes AAAA-MM opcional', () => {
    expect(consultaCotaSchema.parse({})).toEqual({});
    expect(consultaCotaSchema.parse({ mes: '2026-11' }).mes).toBe('2026-11');
    expect(consultaCotaSchema.safeParse({ mes: '2026-1' }).success).toBe(false);
  });

  it('cota > 0 e ≤ 5000, ou null', () => {
    expect(atualizarCotaSchema.parse({ cotaLitrosMes: null }).cotaLitrosMes).toBeNull();
    expect(atualizarCotaSchema.parse({ cotaLitrosMes: 5000 }).cotaLitrosMes).toBe(5000);
    for (const v of [0, -1, 5000.01, undefined]) {
      expect(atualizarCotaSchema.safeParse({ cotaLitrosMes: v }).success).toBe(false);
    }
  });
});
