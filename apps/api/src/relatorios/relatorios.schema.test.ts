import { describe, expect, it } from 'vitest';
import { filtrosRelatorioSchema } from './relatorios.schema';

describe('filtrosRelatorioSchema', () => {
  it('usa mês como padrão e aceita filial', () => {
    expect(filtrosRelatorioSchema.parse({})).toEqual({ periodo: 'mes' });
    expect(filtrosRelatorioSchema.parse({ periodo: 'ano', filial: 'Sinop' })).toEqual({
      periodo: 'ano',
      filial: 'Sinop',
    });
  });
  it('recusa período desconhecido', () => {
    expect(filtrosRelatorioSchema.safeParse({ periodo: 'decada' }).success).toBe(false);
  });
});
