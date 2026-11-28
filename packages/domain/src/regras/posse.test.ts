import { describe, expect, it } from 'vitest';
import { decidirPosse } from './posse';

const ana = { condutorId: 'ana' };

describe('decidirPosse', () => {
  it('saída sem posse abre; com outra pessoa encerra a atual e abre', () => {
    expect(decidirPosse({ tipo: 'saida', condutorId: 'joao', posseAberta: null })).toMatchObject({
      acao: 'abrir',
      encerrarAtual: false,
    });
    expect(decidirPosse({ tipo: 'saida', condutorId: 'joao', posseAberta: ana })).toMatchObject({
      acao: 'abrir',
      encerrarAtual: true,
    });
  });

  it('saída de quem já está com o veículo mantém', () => {
    expect(decidirPosse({ tipo: 'saida', condutorId: 'ana', posseAberta: ana }).acao).toBe(
      'manter',
    );
    expect(decidirPosse({ tipo: 'passagem', condutorId: 'ana', posseAberta: ana }).acao).toBe(
      'manter',
    );
  });

  it('retorno só encerra a posse da própria pessoa', () => {
    expect(decidirPosse({ tipo: 'retorno', condutorId: 'ana', posseAberta: ana }).acao).toBe(
      'encerrar',
    );
    expect(decidirPosse({ tipo: 'retorno', condutorId: 'joao', posseAberta: ana })).toMatchObject({
      acao: 'manter',
      motivo: expect.stringContaining('posse atual mantida'),
    });
    expect(decidirPosse({ tipo: 'retorno', condutorId: 'joao', posseAberta: null })).toMatchObject({
      acao: 'manter',
      motivo: expect.stringContaining('Nenhuma posse'),
    });
  });

  it('passagem encerra a atual e abre a do próximo', () => {
    expect(decidirPosse({ tipo: 'passagem', condutorId: 'joao', posseAberta: ana })).toEqual({
      acao: 'abrir',
      encerrarAtual: true,
      motivo: 'Veículo passado a outro condutor.',
    });
  });
});
