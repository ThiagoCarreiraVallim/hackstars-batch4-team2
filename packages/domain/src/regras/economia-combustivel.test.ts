import { describe, expect, it } from 'vitest';
import {
  calcularEconomiaCombustivel,
  chaveCidade,
  economiaDoGrupo,
  percentil,
  precoPago,
  produtoDoAbastecimento,
  referenciasDePreco,
  ultimoMesFechado,
  type GrupoAbastecimento,
  type PrecoRede,
} from './economia-combustivel';

// Dados sintéticos: cidades, postos e preços inventados.
const REDE: PrecoRede[] = [
  { cidade: 'Cidade Alfa', produto: 'gasolina', preco: 6.0, posto: 'Posto Teste C' },
  { cidade: 'CIDADE ALFA', produto: 'gasolina', preco: 5.6, posto: 'Posto Teste B' },
  { cidade: 'cidade alfa ', produto: 'gasolina', preco: 5.2, posto: 'Posto Teste A' },
  { cidade: 'Cidade Alfa', produto: 'gasolina', preco: 6.4, posto: 'Posto Teste D' },
  { cidade: 'Cidade Alfa', produto: 'gasolina', preco: 6.8, posto: 'Posto Teste E' },
  { cidade: 'Cidade Beta', produto: 'diesel_s10', preco: 5.9, posto: 'Posto Teste F' },
];

const grupo = (g: Partial<GrupoAbastecimento>): GrupoAbastecimento => ({
  mes: '2031-05',
  empresa: 'Empresa Teste',
  cidade: 'Cidade Alfa',
  combustivel: 'gasolina',
  produtoPrime: 'GASOLINA COMUM',
  precoLitro: 6.5,
  litros: 100,
  valor: 650,
  quantidade: 1,
  ...g,
});

describe('percentil', () => {
  it.each([
    [[5.2, 5.6, 6.0, 6.4, 6.8], 0.25, 5.6],
    [[5.2, 5.6, 6.0, 6.4, 6.8], 0, 5.2],
    [[6.8, 5.2], 0.25, 5.6],
    [[7], 0.25, 7],
    [[1, 2, 3, 4], 0.25, 1.75],
  ])('%j p%s = %s', (valores, p, esperado) => {
    expect(percentil(valores, p)).toBeCloseTo(esperado, 6);
  });

  it('lista vazia é erro', () => {
    expect(() => percentil([], 0.25)).toThrow();
  });
});

describe('chaveCidade e produtoDoAbastecimento', () => {
  it.each([
    ['Cuiabá', 'cuiaba'],
    ['  VÁRZEA   GRANDE ', 'varzea grande'],
    ['Não informada', null],
    ['', null],
    [null, null],
  ])('chaveCidade(%j) = %j', (cidade, esperado) => {
    expect(chaveCidade(cidade)).toBe(esperado);
  });

  it.each([
    ['gasolina', 'GASOLINA ADITIVADA', 'gasolina'],
    ['etanol', null, 'etanol'],
    ['diesel', 'DIESEL S10', 'diesel_s10'],
    ['diesel', 'DIESEL S-10', 'diesel_s10'],
    ['diesel', 'DIESEL COMUM', 'diesel'],
    ['diesel', null, 'diesel'],
    ['flex', null, null],
  ] as const)('%s + %j → %j', (combustivel, produto, esperado) => {
    expect(produtoDoAbastecimento(combustivel, produto)).toBe(esperado);
  });
});

describe('referenciasDePreco', () => {
  it('p25, mínimo e posto mais barato por cidade e produto, ignorando preço zero', () => {
    const refs = referenciasDePreco([
      ...REDE,
      { cidade: 'Cidade Alfa', produto: 'gasolina', preco: 0, posto: 'Zerado' },
      { cidade: null, produto: 'gasolina', preco: 1, posto: 'Sem cidade' },
    ]);
    expect(refs.get('cidade alfa|gasolina')).toEqual({
      p25: 5.6,
      minimo: 5.2,
      postoMaisBarato: 'Posto Teste A',
    });
    expect(refs.get('cidade beta|diesel_s10')?.p25).toBe(5.9);
    expect(refs.size).toBe(2);
  });

  it('empate no menor preço: posto em ordem alfabética', () => {
    const refs = referenciasDePreco([
      { cidade: 'X', produto: 'etanol', preco: 4, posto: 'Posto Z' },
      { cidade: 'X', produto: 'etanol', preco: 4, posto: 'Posto M' },
    ]);
    expect(refs.get('x|etanol')?.postoMaisBarato).toBe('Posto M');
  });
});

describe('economiaDoGrupo (tabela)', () => {
  const ref = { p25: 5.6, minimo: 5.2, postoMaisBarato: 'Posto Teste A' };
  it.each([
    ['acima das duas referências', 6.5, 100, ref, { conservadora: 90, maxima: 130 }],
    ['entre o mínimo e o p25', 5.4, 100, ref, { conservadora: 0, maxima: 20 }],
    ['abaixo da referência: economia 0', 5.0, 100, ref, { conservadora: 0, maxima: 0 }],
    ['sem referência', 6.5, 100, undefined, null],
  ])('%s', (_caso, preco, litros, r, esperado) => {
    const e = economiaDoGrupo(grupo({ precoLitro: preco, litros }), r);
    if (esperado === null) expect(e).toBeNull();
    else {
      expect(e!.conservadora).toBeCloseTo(esperado.conservadora, 6);
      expect(e!.maxima).toBeCloseTo(esperado.maxima, 6);
    }
  });

  it('sem preço por litro usa valor ÷ litros', () => {
    expect(precoPago({ precoLitro: null, litros: 50, valor: 300 })).toBe(6);
    expect(precoPago({ precoLitro: 0, litros: 0, valor: 10 })).toBe(0);
  });
});

describe('calcularEconomiaCombustivel', () => {
  const grupos = [
    // 100 L a 6,50 na Cidade Alfa: conservadora 90, máxima 130
    grupo({ quantidade: 2 }),
    // abaixo da referência: 0
    grupo({ precoLitro: 5.0, litros: 40, valor: 200, mes: '2031-04' }),
    // sem preço da rede na cidade: entra só no gasto
    grupo({ cidade: 'Cidade Gama', litros: 50, valor: 325 }),
    // diesel S10 na Cidade Beta: 6,10 − 5,90 = 0,20 × 200 L = 40 (as duas)
    grupo({
      combustivel: 'diesel',
      produtoPrime: 'DIESEL S10',
      cidade: 'Cidade Beta',
      precoLitro: 6.1,
      litros: 200,
      valor: 1220,
      empresa: null,
    }),
    // flex: sem referência
    grupo({ combustivel: 'flex', produtoPrime: null, litros: 10, valor: 65, mes: '2031-04' }),
  ];

  it('KPIs, cobertura, por mês × empresa e por cidade do último mês fechado', () => {
    const r = calcularEconomiaCombustivel(grupos, REDE, '2031-05');
    expect(r.kpis).toEqual({
      gasto: 2460,
      economiaConservadora: 130,
      economiaMaxima: 170,
      percentualConservadora: 5.3,
      percentualMaxima: 6.9,
    });
    expect(r.cobertura).toEqual({ abastecimentosComReferencia: 4, total: 6 });
    expect(r.porMes).toEqual([
      {
        mes: '2031-04',
        empresa: 'Empresa Teste',
        gasto: 265,
        litros: 50,
        economiaConservadora: 0,
        economiaMaxima: 0,
      },
      {
        mes: '2031-05',
        empresa: 'Empresa Teste',
        gasto: 975,
        litros: 150,
        economiaConservadora: 90,
        economiaMaxima: 130,
      },
      {
        mes: '2031-05',
        empresa: 'Sem empresa',
        gasto: 1220,
        litros: 200,
        economiaConservadora: 40,
        economiaMaxima: 40,
      },
    ]);
    expect(r.porCidade).toEqual([
      {
        cidade: 'Cidade Alfa',
        combustivel: 'gasolina',
        litrosMes: 100,
        precoMedioPago: 6.5,
        menorPrecoHoje: 5.2,
        postoMaisBarato: 'Posto Teste A',
        economiaMes: 130,
      },
      {
        cidade: 'Cidade Beta',
        combustivel: 'diesel_s10',
        litrosMes: 200,
        precoMedioPago: 6.1,
        menorPrecoHoje: 5.9,
        postoMaisBarato: 'Posto Teste F',
        economiaMes: 40,
      },
      {
        cidade: 'Cidade Gama',
        combustivel: 'gasolina',
        litrosMes: 50,
        precoMedioPago: 6.5,
        menorPrecoHoje: null,
        postoMaisBarato: null,
        economiaMes: null,
      },
    ]);
  });

  it('sem dados: tudo zero, sem NaN', () => {
    const r = calcularEconomiaCombustivel([], [], null);
    expect(r.kpis).toEqual({
      gasto: 0,
      economiaConservadora: 0,
      economiaMaxima: 0,
      percentualConservadora: 0,
      percentualMaxima: 0,
    });
    expect(r.porMes).toEqual([]);
    expect(r.porCidade).toEqual([]);
    expect(r.cobertura).toEqual({ abastecimentosComReferencia: 0, total: 0 });
  });

  it('cidade vazia vira "Não informada" na tabela', () => {
    const r = calcularEconomiaCombustivel([grupo({ cidade: null })], REDE, '2031-05');
    expect(r.porCidade[0]!.cidade).toBe('Não informada');
    expect(r.porCidade[0]!.economiaMes).toBeNull();
  });
});

describe('ultimoMesFechado', () => {
  it.each([
    ['2031-01', '2031-03', '2031-06', '2031-03'],
    ['2031-01', '2031-06', '2031-06', '2031-05'],
    ['2031-01', '2031-01', '2031-01', '2031-01'],
    ['2030-11', '2031-01', '2031-01', '2030-12'],
  ])('de %s até %s com mês atual %s → %s', (de, ate, atual, esperado) => {
    expect(ultimoMesFechado(de, ate, atual)).toBe(esperado);
  });
});
