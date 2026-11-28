import { describe, expect, it } from 'vitest';
import { chavesParaCamel, chavesParaSnake, paraCamel, paraSnake } from './caixa';

describe('conversão de caixa', () => {
  it('converte nomes', () => {
    expect(paraSnake('capacidadeTanqueL')).toBe('capacidade_tanque_l');
    expect(paraSnake('kmAtual')).toBe('km_atual');
    expect(paraCamel('capacidade_tanque_l')).toBe('capacidadeTanqueL');
    expect(paraCamel('filial_id')).toBe('filialId');
    expect(paraCamel('placa')).toBe('placa');
  });

  it('converte objetos aninhados e listas, sem mexer em Date', () => {
    const data = new Date('2026-11-28T12:00:00Z');
    expect(
      chavesParaSnake({ kmAtual: 1, cartao: { cartaoFinal: '1234' }, itens: [{ abertoEm: data }] }),
    ).toEqual({ km_atual: 1, cartao: { cartao_final: '1234' }, itens: [{ aberto_em: data }] });
    expect(chavesParaCamel({ filial_id: 'x', lista: [{ id_mensagem: 'm' }] })).toEqual({
      filialId: 'x',
      lista: [{ idMensagem: 'm' }],
    });
  });

  it('mantém primitivos e null', () => {
    expect(chavesParaSnake(null)).toBeNull();
    expect(chavesParaSnake('texto')).toBe('texto');
    expect(chavesParaCamel(undefined)).toBeUndefined();
  });
});
