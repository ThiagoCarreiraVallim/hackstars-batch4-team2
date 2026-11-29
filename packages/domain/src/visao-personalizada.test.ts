import { describe, expect, it } from 'vitest';
import {
  DIMENSOES_VISAO,
  ROTULOS_DIMENSAO_VISAO,
  configVisaoSchema,
  dimensoesDoIndicador,
  nomeVisaoSchema,
  periodoVisaoSchema,
} from './visao-personalizada';

const base = {
  versao: 1,
  indicador: 'gasto',
  grafico: 'barras',
  linhas: 'mes',
  colunas: 'categoria',
  filtros: { categoria: ['combustivel'], empresa: [] },
  periodo: { de: '2025-01', ate: '2025-12' },
};

describe('configVisaoSchema', () => {
  it('aceita a configuração do contrato', () => {
    expect(configVisaoSchema.parse(base)).toEqual(base);
    expect(configVisaoSchema.parse({ ...base, colunas: null, filtros: {} }).colunas).toBeNull();
  });

  it('recusa versão, indicador, dimensão ou filtro desconhecidos', () => {
    expect(configVisaoSchema.safeParse({ ...base, versao: 2 }).success).toBe(false);
    expect(configVisaoSchema.safeParse({ ...base, indicador: 'km' }).success).toBe(false);
    expect(configVisaoSchema.safeParse({ ...base, linhas: 'placa' }).success).toBe(false);
    expect(configVisaoSchema.safeParse({ ...base, filtros: { placa: ['x'] } }).success).toBe(false);
    expect(configVisaoSchema.safeParse({ ...base, filtros: { mes: 'x' } }).success).toBe(false);
  });

  it('período: AAAA-MM, de ≤ ate e no máximo 24 meses', () => {
    expect(periodoVisaoSchema.safeParse({ de: '2025-13', ate: '2025-12' }).success).toBe(false);
    expect(periodoVisaoSchema.safeParse({ de: '2025-06', ate: '2025-05' }).success).toBe(false);
    expect(periodoVisaoSchema.safeParse({ de: '2024-01', ate: '2025-12' }).success).toBe(true);
    expect(periodoVisaoSchema.safeParse({ de: '2023-12', ate: '2025-12' }).success).toBe(false);
  });
});

describe('dimensoesDoIndicador', () => {
  it('gasto e litros usam as dimensões dos gastos; bloqueios, as dos bloqueios', () => {
    expect(dimensoesDoIndicador('gasto')).toContain('categoria');
    expect(dimensoesDoIndicador('litros')).toEqual(dimensoesDoIndicador('gasto'));
    expect(dimensoesDoIndicador('bloqueios')).toEqual([
      'mes',
      'empresa',
      'cidade',
      'filial',
      'departamento',
      'regra',
      'veiculo',
      'condutor',
    ]);
  });

  it('toda dimensão tem rótulo', () => {
    for (const d of DIMENSOES_VISAO) expect(ROTULOS_DIMENSAO_VISAO[d]).toBeTruthy();
    expect(ROTULOS_DIMENSAO_VISAO.categoria).toBe('Tipo de gasto');
  });
});

describe('nomeVisaoSchema', () => {
  it('apara espaços e exige 1 a 60 caracteres', () => {
    expect(nomeVisaoSchema.parse('  Diesel por cidade ')).toBe('Diesel por cidade');
    expect(nomeVisaoSchema.safeParse('   ').success).toBe(false);
    expect(nomeVisaoSchema.safeParse('x'.repeat(61)).success).toBe(false);
  });
});
