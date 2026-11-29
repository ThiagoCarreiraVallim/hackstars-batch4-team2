import { describe, expect, it } from 'vitest';
import { CIDADES_UNIDADES, cidadeDaUnidade, codigoDaUnidade, unidadeInexistente } from './unidades';

describe('cidadeDaUnidade', () => {
  it.each([
    ['AMAZ01', 'Lucas do Rio Verde'],
    ['AMAZ02', 'Nova Mutum'],
    ['AMAZ03', 'Sorriso'],
    ['AMAZ04', 'Sinop'],
    ['AMAZ05', 'Matupá'],
    ['AMAZ06', 'Alta Floresta'],
    ['AMAZ12', 'Ipiranga do Norte'],
    ['AMAZ13', 'Tapurah'],
    ['AMAZ14', 'Porto dos Gaúchos'],
  ])('%s → %s (MT)', (codigo, cidade) => {
    expect(cidadeDaUnidade(codigo)).toEqual({ cidade, uf: 'MT' });
  });

  it('o mapa tem só os 9 códigos do cliente', () => {
    expect(Object.keys(CIDADES_UNIDADES)).toHaveLength(9);
  });

  it('aceita a unidade com sufixo, espaço e caixa baixa', () => {
    expect(cidadeDaUnidade('AMAZ03 - SERVICOS')?.cidade).toBe('Sorriso');
    expect(cidadeDaUnidade('  amaz04-PECAS')?.cidade).toBe('Sinop');
  });

  it.each([['AMAZ99'], ['AMAZ08'], ['AMAZ031'], ['FIL01'], ['SEM UNIDADE'], [''], [null]])(
    'código desconhecido %s → null',
    (codigo) => {
      expect(cidadeDaUnidade(codigo)).toBeNull();
    },
  );
});

describe('codigoDaUnidade', () => {
  it('pega letras e dígitos do início', () => {
    expect(codigoDaUnidade('AMAZ12  COMERCIAL')).toBe('AMAZ12');
    expect(codigoDaUnidade('SEM UNIDADE (Prime)')).toBeNull();
    expect(codigoDaUnidade(undefined)).toBeNull();
  });
});

describe('unidadeInexistente', () => {
  it.each([['AMAZ07'], ['AMAZ08'], ['AMAZ09'], ['AMAZ10'], ['AMAZ11 - SERVICOS']])(
    '%s não existe segundo o cliente',
    (codigo) => {
      expect(unidadeInexistente(codigo)).toBe(true);
    },
  );

  it.each([['AMAZ06'], ['AMAZ12'], ['FIL01'], [null]])('%s não é marcada', (codigo) => {
    expect(unidadeInexistente(codigo)).toBe(false);
  });
});
