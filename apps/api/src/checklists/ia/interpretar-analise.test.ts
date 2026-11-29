// Respostas sintéticas do Rekognition (já normalizadas), nenhuma chamada à AWS.
import { describe, expect, it } from 'vitest';
import type { AnaliseFoto } from './cliente-visao';
import {
  LIMIARES,
  ROTULOS_PAINEL,
  ROTULOS_VEICULO,
  interpretarAnalise,
  numerosDeHodometro,
} from './interpretar-analise';

const qualidade = { brilho: 70, nitidez: 60, contraste: 50 };
const analise = (rotulos: [string, number][], textos: string[] = []): AnaliseFoto => ({
  rotulos: rotulos.map(([nome, confianca]) => ({ nome, confianca })),
  qualidade,
  textos: textos.map((texto) => ({ texto, confianca: 99 })),
});
const semRef = { kmReferencia: null };

describe('interpretarAnalise', () => {
  it('veículo com placa Mercosul (com hífen e minúscula)', () => {
    const l = interpretarAnalise(analise([['Car', 97]], ['abc-1d23', 'LOJA']), 'frente', semRef);
    expect(l).toEqual({
      veiculoPresente: true,
      painelPresente: false,
      placaLida: 'ABC1D23',
      kmLido: null,
    });
  });

  it('placa do modelo antigo com espaço; rótulo abaixo de 70 não conta como veículo', () => {
    const l = interpretarAnalise(analise([['Car', 65]], ['ABC 1234']), 'traseira', semRef);
    expect(l.placaLida).toBe('ABC1234');
    expect(l.veiculoPresente).toBe(false);
  });

  it('km com ponto e "km": escolhe o mais perto do informado e ignora 2 dígitos', () => {
    const textos = ['123.456 km', '80', '12:30', '1234567890', '123,900'];
    const l = interpretarAnalise(analise([['Dashboard', 90]], textos), 'painel_hodometro', {
      kmReferencia: 123_500,
    });
    expect(l).toMatchObject({ painelPresente: true, kmLido: 123_456, placaLida: null });
  });

  it('sem km de referência, fica o maior; número lido basta como painel', () => {
    const l = interpretarAnalise(analise([], ['045 678', '98765']), 'painel', semRef);
    expect(l).toMatchObject({ painelPresente: true, kmLido: 98_765 });
  });

  it('painel sem número: painel presente pelo rótulo, km nulo', () => {
    const l = interpretarAnalise(analise([['Speedometer', 61]]), 'painel_hodometro', semRef);
    expect(l).toEqual({
      veiculoPresente: false,
      painelPresente: true,
      placaLida: null,
      kmLido: null,
    });
  });

  it('nem rótulo de painel (< 60) nem número: sem painel', () => {
    const l = interpretarAnalise(analise([['Gauge', 59]], ['ok']), 'painel', semRef);
    expect(l.painelPresente).toBe(false);
  });

  it('placa no painel não vira km; número na lateral não vira km', () => {
    expect(interpretarAnalise(analise([], ['ABC1234']), 'painel', semRef).kmLido).toBeNull();
    expect(
      interpretarAnalise(analise([['Truck', 90]], ['3333-4444']), 'lateral_direita', semRef),
    ).toMatchObject({ kmLido: null, placaLida: null, veiculoPresente: true });
  });

  it('constantes num só lugar', () => {
    expect(ROTULOS_VEICULO).toContain('License Plate');
    expect(ROTULOS_PAINEL).toContain('Odometer');
    expect(LIMIARES).toMatchObject({
      NITIDEZ_MINIMA: 10,
      BRILHO_MINIMO: 15,
      SALTO_KM_MAXIMO: 5000,
    });
  });
});

describe('numerosDeHodometro', () => {
  it('3 a 7 dígitos, sem separador de milhar', () => {
    expect(numerosDeHodometro('ODO 1.234.567 km')).toEqual([1_234_567]);
    expect(numerosDeHodometro('12 345')).toEqual([345]);
    expect(numerosDeHodometro('sem número')).toEqual([]);
  });
});
