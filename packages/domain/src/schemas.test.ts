import { describe, expect, it } from 'vitest';
import { departamentoSchema, placaSchema, veiculoSchema } from './schemas';

describe('schemas', () => {
  it('departamento aceita slug livre e exige ativo', () => {
    const base = { id: '3f2b8c1e-5a4d-4c8e-9a41-0b7c2d9e6f10', nome: 'Locação de máquinas' };
    expect(
      departamentoSchema.safeParse({ ...base, codigo: 'locacao_de_maquinas', ativo: true }).success,
    ).toBe(true);
    expect(departamentoSchema.safeParse({ ...base, codigo: 'Locação', ativo: true }).success).toBe(
      false,
    );
    expect(
      departamentoSchema.safeParse({ ...base, codigo: 'x'.repeat(51), ativo: true }).success,
    ).toBe(false);
    expect(departamentoSchema.safeParse({ ...base, codigo: 'servicos' }).success).toBe(false);
  });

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

  it('veiculoSchema aceita veículo sem departamento fixo (como o banco)', () => {
    const r = veiculoSchema.safeParse({
      id: '00000000-0000-4000-8000-000000000001',
      placa: 'ABC1D23',
      marca: 'Fiat',
      modelo: 'Strada',
      ano: 2024,
      filialId: '00000000-0000-4000-8000-000000000002',
      departamentoId: null,
      condutorId: null,
      situacao: 'ativo',
      kmAtual: 0,
    });
    expect(r.success).toBe(true);
  });
});
