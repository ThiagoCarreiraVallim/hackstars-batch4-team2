import { describe, expect, it } from 'vitest';
import { mascararDadosPessoais } from './lgpd';

describe('mascararDadosPessoais', () => {
  it('mascara CPF e CNH e mantém o resto', () => {
    expect(mascararDadosPessoais({ nome: 'João', cpf: '52998224725', cnh: '04512345678' })).toEqual(
      { nome: 'João', cpf: '***.982.247-**', cnh: '*******5678' },
    );
  });

  it('não inventa campos ausentes', () => {
    expect(mascararDadosPessoais({ nome: 'Ana', cnh: null })).toEqual({ nome: 'Ana', cnh: null });
  });
});
