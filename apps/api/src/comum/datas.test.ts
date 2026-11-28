import { describe, expect, it } from 'vitest';
import { diaIso, fimDoDia, inicioDoDia } from './datas';

describe('datas', () => {
  it('diaIso', () => {
    expect(diaIso(new Date('2026-12-10T00:00:00Z'))).toBe('2026-12-10');
    expect(diaIso(null)).toBeNull();
    expect(diaIso(undefined)).toBeNull();
  });

  it('limites do dia em Cuiabá', () => {
    expect(inicioDoDia('2026-11-28').toISOString()).toBe('2026-11-28T04:00:00.000Z');
    expect(fimDoDia('2026-11-28').toISOString()).toBe('2026-11-29T04:00:00.000Z');
  });
});
