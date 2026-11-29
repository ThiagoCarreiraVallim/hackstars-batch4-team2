import { describe, expect, it } from 'vitest';
import { RESULTADO } from './__fixtures__/respostas';
import { resultadoSchema } from './api';
import { DICA_META, VISOES_METAS, lerVisaoMetas, seriesDaVisao } from './visoes';

const linhas = resultadoSchema.parse(RESULTADO).linhas;

describe('visões do card Tendência das metas', () => {
  it('padrões do protótipo v14', () => {
    expect(VISOES_METAS.map((v) => v.rotulo)).toEqual([
      'Gastos x meta',
      'Combustível por tipo',
      'Manutenção',
      'Custo por km',
      'Checklists em dia',
    ]);
    const gastos = seriesDaVisao('gastos', linhas);
    expect(gastos).toMatchObject({ padrao: 'linhas', meta: 1, dica: DICA_META });
    expect(gastos.series.map((s) => s.rotulo)).toEqual([
      'Combustível',
      'Manutenção',
      'Custo por km',
    ]);
    const comb = seriesDaVisao('combustivel', linhas);
    expect(comb.padrao).toBe('separados');
    expect(comb.series.map((s) => s.rotulo)).toEqual(['Total', 'Etanol', 'Gasolina', 'Diesel']);
    expect(comb.dica).toContain('Cada tipo de combustível comparado com a meta.');
    expect(seriesDaVisao('checklists', linhas).meta).toBe(0.9);
    expect(seriesDaVisao('manutencao', linhas).series).toHaveLength(1);
    expect(seriesDaVisao('custo_km', linhas).series[0]!.chave).toBe('custoKm');
  });

  it('lê a visão da URL', () => {
    expect(lerVisaoMetas('manutencao')).toBe('manutencao');
    expect(lerVisaoMetas(['custo_km'])).toBe('custo_km');
    expect(lerVisaoMetas('outra')).toBe('gastos');
    expect(lerVisaoMetas(undefined)).toBe('gastos');
  });
});
