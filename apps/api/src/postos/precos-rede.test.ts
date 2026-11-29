import { describe, expect, it } from 'vitest';
import { resumirPrecosRede, type PrecoVigenteRede } from './precos-rede';

const dia = (d: number) => new Date(Date.UTC(2026, 10, d));
const linha = (x: Partial<PrecoVigenteRede>): PrecoVigenteRede => ({
  postoId: 'p1',
  posto: 'Posto A',
  cidade: 'Sinop',
  uf: 'MT',
  produto: 'gasolina',
  preco: 6.5,
  atualizadoEm: dia(27),
  coletadoEm: dia(27),
  origem: 'rpa',
  ...x,
});

describe('resumirPrecosRede', () => {
  it('menor, maior, média, mais barato e coleta mais recente por cidade e produto', () => {
    const [g] = resumirPrecosRede([
      linha({ postoId: 'p1', posto: 'Posto A', preco: 6.59 }),
      linha({
        postoId: 'p2',
        posto: 'Posto B',
        preco: 6.19,
        origem: 'manual',
        coletadoEm: dia(28),
      }),
      linha({ postoId: 'p3', posto: 'Posto C', preco: 6.4, atualizadoEm: dia(29) }),
    ]);
    expect(g).toEqual({
      cidade: 'Sinop',
      uf: 'MT',
      produto: 'gasolina',
      postos: 3,
      menorPreco: 6.19,
      maiorPreco: 6.59,
      mediaPreco: 6.393,
      maisBarato: { id: 'p2', nome: 'Posto B', preco: 6.19, origem: 'manual' },
      manuais: 1,
      coletadoEm: dia(28),
      atualizadoEm: dia(29),
    });
  });

  it('empate no preço: o nome em ordem alfabética', () => {
    const [g] = resumirPrecosRede([
      linha({ postoId: 'z', posto: 'Zebra', preco: 6 }),
      linha({ postoId: 'a', posto: 'Avenida', preco: 6 }),
    ]);
    expect(g!.maisBarato.id).toBe('a');
  });

  it('cidade em ordem alfabética (sem cidade no fim) e produto na ordem do domínio', () => {
    const r = resumirPrecosRede([
      linha({ cidade: 'Sinop', produto: 'diesel_s10' }),
      linha({ cidade: null, uf: null, produto: 'gasolina' }),
      linha({ cidade: 'Sinop', produto: 'gasolina' }),
      linha({ cidade: 'Cuiabá', produto: 'etanol' }),
    ]);
    expect(r.map((g) => `${g.cidade}:${g.produto}`)).toEqual([
      'Cuiabá:etanol',
      'Sinop:gasolina',
      'Sinop:diesel_s10',
      'null:gasolina',
    ]);
  });

  it('sem preços: lista vazia', () => {
    expect(resumirPrecosRede([])).toEqual([]);
  });
});
