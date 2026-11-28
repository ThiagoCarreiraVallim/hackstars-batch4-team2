import { describe, expect, it } from 'vitest';
import { placaSchema, veiculoSchema } from './schemas';

describe('schemas', () => {
  it('placaSchema normaliza e valida', () => {
    expect(placaSchema.parse('abc-1d23')).toBe('ABC1D23');
    expect(placaSchema.safeParse('XX-0').success).toBe(false);
  });

  it('veiculoSchema rejeita dados inválidos com mensagens por campo', () => {
    const r = veiculoSchema.safeParse({ placa: '???', ano: 1800 });
    expect(r.success).toBe(false);
    const campos = r.error?.issues.map((i) => i.path[0]);
    expect(campos).toEqual(expect.arrayContaining(['id', 'placa', 'ano', 'situacao']));
  });
});
