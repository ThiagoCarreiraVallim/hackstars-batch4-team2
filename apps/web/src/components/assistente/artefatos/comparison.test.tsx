import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { COMPARISON } from '@/lib/assistente/__fixtures__/chat';
import { ArtefatoComparison, variacao } from './comparison';

describe('ArtefatoComparison', () => {
  it('um KPI por item e a variação sobre o primeiro', () => {
    const html = renderToStaticMarkup(
      <ArtefatoComparison artefato={COMPARISON} recorte={{ periodo: null }} destino="/painel" />,
    );
    expect(html).toContain('Sinop x Sorriso');
    expect(html).toContain('R$ 1.000,00');
    expect(html).toContain('R$ 1.250,00');
    expect(html).toContain('+25%');
    expect(html).toContain('em relação a Sinop');
    expect(html).toContain('12 veículos');
  });

  it('sem itens: aviso', () => {
    const html = renderToStaticMarkup(
      <ArtefatoComparison
        artefato={{ ...COMPARISON, items: [] }}
        recorte={{ periodo: null }}
        destino={null}
      />,
    );
    expect(html).toContain('Nada para comparar');
  });
});

describe('variacao', () => {
  it('base zero ou vazia: sem variação; queda e empate', () => {
    expect(variacao(10, 0, 'A')).toBeUndefined();
    expect(variacao(null, 10, 'A')).toBeUndefined();
    expect(variacao(5, 10, 'A')).toMatchObject({ valor: '-50%', direcao: 'desce' });
    expect(variacao(10, 10, 'A')).toMatchObject({ valor: '0%', direcao: 'estavel' });
  });
});
