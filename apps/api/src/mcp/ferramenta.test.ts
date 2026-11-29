import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { CONDUTOR, FROTA, GESTOR } from '../__fixtures__/mcp';
import {
  MAX_RESUMO,
  cortarResumo,
  diaBr,
  diaCuiaba,
  esquemaEntrada,
  ferramenta,
  mesBr,
  numero,
  periodoBr,
  podeUsar,
  reais,
  resolverPeriodo,
} from './ferramenta';

const exemplo = ferramenta({
  nome: 'exemplo',
  titulo: 'Exemplo',
  descricao: 'Só para teste.',
  entrada: z.object({
    filialId: z.uuid().optional().describe('Unidade.'),
    agruparPor: z.enum(['mes', 'filial']).default('mes'),
  }),
  artefato: 'metric',
  escopos: ['painel:ler'],
  permite: (u) => u.papel !== 'diretoria',
  async executar() {
    return { resumo: 'ok', artefato: { kind: 'metric', title: 'x', value: 1, unit: 'quantidade' } };
  },
});

describe('ferramenta', () => {
  it('podeUsar exige todos os escopos e a regra de papel', () => {
    expect(podeUsar(exemplo, GESTOR)).toBe(true);
    expect(podeUsar(exemplo, CONDUTOR)).toBe(false);
    expect(podeUsar(exemplo, { ...FROTA, papel: 'diretoria' })).toBe(false);
    expect(podeUsar({ ...exemplo, permite: undefined }, FROTA)).toBe(true);
  });

  it('esquemaEntrada: JSON Schema em snake_case, sem $schema, com descrições e padrão', () => {
    const s = esquemaEntrada(exemplo) as {
      $schema?: string;
      type: string;
      properties: Record<string, { description?: string; default?: unknown }>;
    };
    expect(s.$schema).toBeUndefined();
    expect(s.type).toBe('object');
    expect(Object.keys(s.properties)).toEqual(['filial_id', 'agrupar_por']);
    expect(s.properties.filial_id!.description).toBe('Unidade.');
    expect(s.properties.agrupar_por!.default).toBe('mes');
  });

  it('cortarResumo respeita o limite de 600 caracteres', () => {
    expect(cortarResumo('  curto ')).toBe('curto');
    const longo = cortarResumo('x'.repeat(1000));
    expect(longo).toHaveLength(MAX_RESUMO);
    expect(longo.endsWith('…')).toBe(true);
  });

  it('resolverPeriodo usa o mês atual de Cuiabá', () => {
    // 02:00 UTC do dia 1º ainda é o mês anterior em Cuiabá
    const agora = new Date('2026-12-01T02:00:00Z');
    expect(resolverPeriodo({}, agora)).toEqual({ de: '2026-11', ate: '2026-11' });
    expect(resolverPeriodo({ de: '2026-01' }, agora)).toEqual({ de: '2026-01', ate: '2026-11' });
    expect(resolverPeriodo({ ate: '2026-05' }, agora)).toEqual({ de: '2026-05', ate: '2026-05' });
    expect(resolverPeriodo({ de: '2027-02' }, agora)).toEqual({ de: '2027-02', ate: '2027-02' });
  });

  it('formata dinheiro, números e datas em pt-BR', () => {
    expect(reais(123456)).toBe('R$ 1.234,56');
    expect(numero(1234.567, 1)).toBe('1.234,6');
    expect(mesBr('2026-10')).toBe('10/2026');
    expect(periodoBr({ de: '2026-10', ate: '2026-10' })).toBe('10/2026');
    expect(periodoBr({ de: '2026-09', ate: '2026-10' })).toBe('09/2026 a 10/2026');
    expect(diaCuiaba(new Date('2026-11-20T03:00:00Z'))).toBe('2026-11-19');
    expect(diaBr('2026-11-19')).toBe('19/11/2026');
  });
});
