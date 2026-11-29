import { describe, expect, it } from 'vitest';
import { RANKING, RESUMO } from '../metas/__fixtures__/respostas';
import { rankingSchema, resumoSchema } from './api';

describe('respostas da diretoria', () => {
  it('resumo e ranking em camelCase; empresa nula vira "Sem empresa"', () => {
    const r = resumoSchema.parse(RESUMO);
    expect(r.melhores[0]).toMatchObject({ posicao: 1, cidade: 'Alfa', excessoMetaReais: -1928.62 });
    expect(r.gastoMensal[0]).toEqual({
      mes: '2026-11',
      combustivel: 9800,
      manutencao: 4000,
      locacao: 2000,
    });
    const k = rankingSchema.parse({
      ...RANKING,
      itens: [{ ...RANKING.itens[0], empresa: null }],
    });
    expect(k.itens[0]!.empresa).toBe('Sem empresa');
    expect(rankingSchema.safeParse({ itens: [{}] }).success).toBe(false);
  });
});
