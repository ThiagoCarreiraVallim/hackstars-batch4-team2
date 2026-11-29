import { describe, expect, it, vi } from 'vitest';
import { posto } from './__fixtures__/campo';
import type { PostoCampo } from './api';
import {
  buscarRecomendacao,
  compararFlex,
  distanciaKm,
  enderecoDoPosto,
  maisBaratos,
  precoDoProduto,
  textoComparacao,
  textoDistancia,
  urlRota,
  type ProdutoPosto,
} from './postos';

/** API falsa de postos: cada produto devolve a lista dada (vazia se faltar). */
function apiPostos(porProduto: Partial<Record<ProdutoPosto, PostoCampo[]>>) {
  const postos = vi.fn(async ({ produto }: { produto?: ProdutoPosto }) =>
    produto ? (porProduto[produto] ?? []) : [],
  );
  return { api: { postos }, postos };
}

describe('precoDoProduto', () => {
  it('pega o preço mais recente do produto (edição manual mais nova vale)', () => {
    const p = posto(1, [{ produto: 'etanol', preco: 4.5 }]);
    p.precos.push(
      { produto: 'etanol', preco: 4.2, atualizadoEm: new Date('2025-11-26T12:00:00Z') },
      { produto: 'etanol', preco: 3.9, atualizadoEm: new Date('2025-11-20T12:00:00Z') },
    );
    expect(precoDoProduto(p, 'etanol')).toEqual({
      preco: 4.2,
      atualizadoEm: new Date('2025-11-26T12:00:00Z'),
    });
  });

  it('null quando o posto não tem o produto', () => {
    expect(precoDoProduto(posto(1, [{ produto: 'gasolina', preco: 6 }]), 'diesel')).toBeNull();
  });
});

describe('maisBaratos', () => {
  it('descarta posto sem preço, ordena do mais barato e corta em 3', () => {
    const lista = [
      posto(1, [{ produto: 'gasolina', preco: 6.2 }]),
      posto(2, [{ produto: 'gasolina', preco: 5.9 }]),
      posto(3, [{ produto: 'etanol', preco: 4 }]),
      posto(4, [{ produto: 'gasolina', preco: 6.0 }]),
      posto(5, [{ produto: 'gasolina', preco: 6.5 }]),
    ];
    expect(maisBaratos(lista, 'gasolina').map((r) => [r.posto.nome, r.preco])).toEqual([
      ['Posto Teste 2', 5.9],
      ['Posto Teste 4', 6.0],
      ['Posto Teste 1', 6.2],
    ]);
  });
});

describe('compararFlex', () => {
  const r = (preco: number) =>
    maisBaratos([posto(1, [{ produto: 'gasolina', preco }])], 'gasolina');

  it('etanol a até 70 % da gasolina compensa', () => {
    expect(compararFlex(r(4.13), r(5.9))).toEqual({ vence: 'etanol', percentual: 70 });
  });

  it('acima de 70 % a gasolina compensa', () => {
    expect(compararFlex(r(4.5), r(6))).toEqual({ vence: 'gasolina', percentual: 75 });
  });

  it('null quando falta um dos dois ou a gasolina vem zerada', () => {
    expect(compararFlex([], r(6))).toBeNull();
    expect(compararFlex(r(4), [])).toBeNull();
    expect(compararFlex(r(4), r(0))).toBeNull();
  });

  it('texto de cada caso', () => {
    expect(textoComparacao({ vence: 'etanol', percentual: 68 })).toBe(
      'Etanol compensa: 68 % do preço da gasolina.',
    );
    expect(textoComparacao({ vence: 'gasolina', percentual: 75 })).toBe(
      'Gasolina compensa: o etanol está a 75 % do preço da gasolina.',
    );
  });
});

describe('buscarRecomendacao', () => {
  const gas = [posto(1, [{ produto: 'gasolina', preco: 6 }])];
  const eta = [posto(2, [{ produto: 'etanol', preco: 4 }])];

  it('flex: busca os dois e recomenda etanol quando compensa', async () => {
    const { api, postos } = apiPostos({ gasolina: gas, etanol: eta });
    const r = await buscarRecomendacao(api, { cidade: 'Cidade Teste', combustivel: 'flex' });
    expect(postos).toHaveBeenCalledWith({ cidade: 'Cidade Teste', produto: 'gasolina', limite: 3 });
    expect(postos).toHaveBeenCalledWith({ cidade: 'Cidade Teste', produto: 'etanol', limite: 3 });
    expect(r.produto).toBe('etanol');
    expect(r.postos[0]?.posto.nome).toBe('Posto Teste 2');
    expect(r.comparacao).toEqual({ vence: 'etanol', percentual: 67 });
  });

  it('flex: lista gasolina quando o etanol não compensa', async () => {
    const caro = [posto(2, [{ produto: 'etanol', preco: 4.8 }])];
    const { api } = apiPostos({ gasolina: gas, etanol: caro });
    const r = await buscarRecomendacao(api, { cidade: 'Cidade Teste', combustivel: 'flex' });
    expect(r.produto).toBe('gasolina');
    expect(r.postos[0]?.posto.nome).toBe('Posto Teste 1');
    expect(r.comparacao).toEqual({ vence: 'gasolina', percentual: 80 });
  });

  it('flex: só etanol na cidade → etanol, sem comparação', async () => {
    const { api } = apiPostos({ etanol: eta });
    const r = await buscarRecomendacao(api, { cidade: 'Cidade Teste', combustivel: 'flex' });
    expect(r).toMatchObject({ produto: 'etanol', comparacao: null });
    expect(r.postos).toHaveLength(1);
  });

  it('flex: nada na cidade → gasolina vazia', async () => {
    const { api } = apiPostos({});
    const r = await buscarRecomendacao(api, { cidade: 'Cidade Teste', combustivel: 'flex' });
    expect(r).toEqual({ produto: 'gasolina', combustivel: 'flex', postos: [], comparacao: null });
  });

  it('diesel: prefere S10', async () => {
    const s10 = [posto(1, [{ produto: 'diesel_s10', preco: 6.1 }])];
    const { api, postos } = apiPostos({ diesel_s10: s10 });
    const r = await buscarRecomendacao(api, { cidade: 'Cidade Teste', combustivel: 'diesel' });
    expect(r.produto).toBe('diesel_s10');
    expect(postos).toHaveBeenCalledTimes(1);
  });

  it('diesel sem S10 cai no diesel comum', async () => {
    const comum = [posto(1, [{ produto: 'diesel', preco: 5.8 }])];
    const { api, postos } = apiPostos({ diesel: comum });
    const r = await buscarRecomendacao(api, { cidade: 'Cidade Teste', combustivel: 'diesel' });
    expect(r.produto).toBe('diesel');
    expect(r.postos[0]?.preco).toBe(5.8);
    expect(postos).toHaveBeenLastCalledWith({
      cidade: 'Cidade Teste',
      produto: 'diesel',
      limite: 3,
    });
  });

  it('sem combustível no cadastro trata como gasolina; sem cidade não filtra', async () => {
    const { api, postos } = apiPostos({ gasolina: gas });
    const r = await buscarRecomendacao(api, { cidade: null, combustivel: null });
    expect(r).toMatchObject({ produto: 'gasolina', combustivel: 'gasolina' });
    expect(postos).toHaveBeenCalledWith({ cidade: undefined, produto: 'gasolina', limite: 3 });
  });

  it('etanol puro busca só etanol', async () => {
    const { api } = apiPostos({ etanol: eta });
    const r = await buscarRecomendacao(api, { cidade: 'Cidade Teste', combustivel: 'etanol' });
    expect(r.produto).toBe('etanol');
    expect(r.postos).toHaveLength(1);
  });
});

describe('enderecoDoPosto', () => {
  it('junta endereço e bairro e pula o que falta', () => {
    expect(enderecoDoPosto({ endereco: 'Av. Exemplo, 100', bairro: 'Centro' })).toBe(
      'Av. Exemplo, 100, Centro',
    );
    expect(enderecoDoPosto({ endereco: null, bairro: 'Centro' })).toBe('Centro');
    expect(enderecoDoPosto({ endereco: ' ', bairro: null })).toBeNull();
  });
});

describe('urlRota', () => {
  it('usa a coordenada quando há', () => {
    expect(urlRota(posto(1, []))).toBe(
      'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=-11.85,-55.49',
    );
  });

  it('sem lat/lng usa nome, endereço, cidade e UF', () => {
    const url = urlRota(posto(3, []));
    expect(url).toBe(
      `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(
        'Posto Teste 3, Av. Exemplo, 300, Cidade Teste - MT',
      )}`,
    );
  });

  it('pula as partes nulas', () => {
    const p = { ...posto(3, []), endereco: null, uf: null };
    expect(decodeURIComponent(urlRota(p).split('destination=')[1] ?? '')).toBe(
      'Posto Teste 3, Cidade Teste',
    );
  });
});

describe('distância', () => {
  const sinop = { latitude: -11.8604, longitude: -55.5091 };

  it('haversine: zero no mesmo ponto e ~111 km por grau de latitude', () => {
    expect(distanciaKm(sinop, sinop)).toBe(0);
    expect(distanciaKm({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 })).toBeCloseTo(
      111.19,
      1,
    );
  });

  it('texto com uma casa decimal', () => {
    const destino = { latitude: -11.8604 + 0.0108, longitude: -55.5091 };
    expect(textoDistancia(sinop, destino)).toBe('a 1,2 km');
  });

  it('sem posição do condutor ou sem coordenada do posto não mostra nada', () => {
    expect(textoDistancia(null, sinop)).toBeNull();
    expect(textoDistancia(sinop, { latitude: null, longitude: -55 })).toBeNull();
    expect(textoDistancia(sinop, { latitude: -11, longitude: null })).toBeNull();
  });
});
