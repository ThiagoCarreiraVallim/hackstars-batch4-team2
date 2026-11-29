import { describe, expect, it } from 'vitest';
import { blocosDoTexto, trechos } from './texto';

describe('trechos', () => {
  it('separa o negrito; asterisco sem par fica', () => {
    expect(trechos('Gasto de **R$ 10,00** no mês')).toEqual([
      { texto: 'Gasto de ', negrito: false },
      { texto: 'R$ 10,00', negrito: true },
      { texto: ' no mês', negrito: false },
    ]);
    expect(trechos('a * b')).toEqual([{ texto: 'a * b', negrito: false }]);
  });
});

describe('blocosDoTexto', () => {
  it('parágrafos, quebras de linha e listas', () => {
    const blocos = blocosDoTexto(
      'Resumo de outubro:\nsegunda linha\n\n- Sinop: **R$ 5,00**\n* Sorriso\n1. primeiro\n2) segundo\n\nFim.',
    );
    expect(blocos.map((b) => b.tipo)).toEqual(['paragrafo', 'lista', 'lista', 'paragrafo']);
    expect(blocos[0]).toMatchObject({
      tipo: 'paragrafo',
      linhas: [[{ texto: 'Resumo de outubro:' }], [{ texto: 'segunda linha' }]],
    });
    expect(blocos[1]).toMatchObject({ tipo: 'lista', ordenada: false });
    expect(blocos[1]!.tipo === 'lista' && blocos[1]!.itens).toHaveLength(2);
    expect(blocos[2]).toMatchObject({ tipo: 'lista', ordenada: true });
  });

  it('texto seguido de lista no mesmo bloco, e texto vazio', () => {
    expect(blocosDoTexto('Veja:\n- a\ndepois').map((b) => b.tipo)).toEqual([
      'paragrafo',
      'lista',
      'paragrafo',
    ]);
    expect(blocosDoTexto('')).toEqual([]);
  });

  it('não interpreta HTML', () => {
    expect(blocosDoTexto('<b>oi</b>')).toEqual([
      { tipo: 'paragrafo', linhas: [[{ texto: '<b>oi</b>', negrito: false }]] },
    ]);
  });
});
