import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BadgeNota, RankingNota } from './ranking-nota';

const itens = Array.from({ length: 14 }, (_, i) => ({
  chave: `f${i}`,
  rotulo: `Cidade ${i}`,
  empresa: 'Empresa A',
  nota: 95 - i * 5,
}));

describe('RankingNota', () => {
  it('12 melhores com cor da faixa e link que filtra a filial', () => {
    const html = renderToStaticMarkup(
      <RankingNota itens={itens} selecionada="f1" href={(f) => `/filiais-nota?filial=${f}`} />,
    );
    expect(html.match(/<li/g)).toHaveLength(12);
    expect(html).toContain('Mostrando as 12 melhores de 14.');
    expect(html).toContain('href="/filiais-nota?filial=f0"');
    expect(html).toContain('aria-current="true"');
    expect(html).toContain('bg-ok');
    expect(html).toContain('bg-atencao');
    expect(html).toContain('bg-critico');
  });

  it('sem o aviso quando cabe tudo; badge da nota', () => {
    const html = renderToStaticMarkup(<RankingNota itens={itens.slice(0, 2)} href={(f) => f} />);
    expect(html).not.toContain('Mostrando');
    expect(renderToStaticMarkup(<BadgeNota nota={84.5} />)).toContain('nota 84,5');
    expect(renderToStaticMarkup(<BadgeNota nota={null} />)).toContain('nota —');
  });
});
