import { describe, expect, it } from 'vitest';
import { corrigirPostoSchema, precosManuais } from './postos.schema';

describe('corrigirPostoSchema', () => {
  it('aceita correção parcial com preços entre 0 e 20', () => {
    const r = corrigirPostoSchema.parse({
      nome: ' Posto Trevo ',
      distanciaKm: 3.5,
      selo: null,
      precos: { gasolina: 6.39, dieselS10: 6.09 },
    });
    expect(r).toEqual({
      nome: 'Posto Trevo',
      distanciaKm: 3.5,
      selo: null,
      precos: { gasolina: 6.39, dieselS10: 6.09 },
    });
  });

  it('recusa preço fora da faixa, produto desconhecido, selo inválido e corpo vazio', () => {
    expect(corrigirPostoSchema.safeParse({ precos: { diesel: 0 } }).success).toBe(false);
    expect(corrigirPostoSchema.safeParse({ precos: { diesel: 20 } }).success).toBe(false);
    expect(corrigirPostoSchema.safeParse({ precos: { gnv: 4 } }).success).toBe(false);
    expect(corrigirPostoSchema.safeParse({ selo: 'otimo' }).success).toBe(false);
    expect(corrigirPostoSchema.safeParse({}).success).toBe(false);
  });

  it('precosManuais volta a chave do produto ao nome do banco', () => {
    expect(precosManuais({ dieselS10: 6.1, gasolina: 6.3 })).toEqual([
      { produto: 'diesel_s10', preco: 6.1 },
      { produto: 'gasolina', preco: 6.3 },
    ]);
    expect(precosManuais(undefined)).toEqual([]);
  });
});
