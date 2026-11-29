import { describe, expect, it } from 'vitest';
import {
  chamadoSchema,
  DEPARTAMENTOS,
  departamentoSchema,
  placaSchema,
  veiculoSchema,
} from './schemas';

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

  it('chamadoSchema aceita os campos do C5 como opcionais e valida o protocolo', () => {
    const base = {
      id: '00000000-0000-4000-8000-000000000001',
      veiculoId: null,
      abertoPor: 'Condutor',
      canal: 'web',
      categoria: 'Pneu',
      prioridade: 'media',
      status: 'aberto',
      slaHoras: 72,
      responsavel: null,
      descricao: 'furou',
      abertoEm: '2026-11-28T10:00:00-04:00',
    };
    expect(chamadoSchema.safeParse(base).success).toBe(true);
    expect(chamadoSchema.safeParse({ ...base, protocolo: 'OS-20261128-0001' }).success).toBe(true);
    expect(chamadoSchema.safeParse({ ...base, protocolo: 'OS-20261135-07' }).success).toBe(false);
  });

  it('departamentoSchema aceita código livre em slug (C4) e exige ativo', () => {
    const base = { id: '00000000-0000-4000-8000-000000000003', nome: 'Locação', ativo: true };
    expect(departamentoSchema.safeParse({ ...base, codigo: 'locacao_2' }).success).toBe(true);
    for (const codigo of DEPARTAMENTOS) {
      expect(departamentoSchema.safeParse({ ...base, codigo }).success).toBe(true);
    }
    expect(departamentoSchema.safeParse({ ...base, codigo: 'Locação' }).success).toBe(false);
    expect(departamentoSchema.safeParse({ ...base, codigo: 'a'.repeat(51) }).success).toBe(false);
    expect(departamentoSchema.safeParse({ id: base.id, nome: 'X', codigo: 'x' }).success).toBe(
      false,
    );
  });
});
