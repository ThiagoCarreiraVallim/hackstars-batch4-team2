import { describe, expect, it } from 'vitest';
import { ESTADO_INICIAL, listarErros } from './estado-form';

describe('listarErros', () => {
  it('segue a ordem dos rótulos e põe desconhecidas no fim', () => {
    expect(
      listarErros(
        { x: 'erro x', custo: 'negativo', placa: 'inválida' },
        {
          placa: 'Placa',
          custo: 'Valor',
        },
      ),
    ).toEqual(['Placa: inválida', 'Valor: negativo', 'x: erro x']);
  });

  it('sem erros devolve lista vazia', () => {
    expect(listarErros(undefined, {})).toEqual([]);
    expect(ESTADO_INICIAL.ok).toBeNull();
  });
});
