import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Card, CardHeader } from './card';

describe('Card', () => {
  it('renderiza cartão padrão como section', () => {
    const html = renderToStaticMarkup(<Card aria-label="x">conteúdo</Card>);
    expect(html).toMatch(/^<section/);
    expect(html).toContain('rounded-xl border border-border bg-white p-6');
  });

  it('aceita outra tag', () => {
    expect(renderToStaticMarkup(<Card as="article">a</Card>)).toMatch(/^<article/);
  });

  it('cabeçalho com título, descrição e ação', () => {
    const html = renderToStaticMarkup(
      <CardHeader titulo="Saúde dos dados" descricao="novembro" acao={<button>ok</button>} />,
    );
    expect(html).toContain('<h2');
    expect(html).toContain('Saúde dos dados');
    expect(html).toContain('novembro');
    expect(html).toContain('<button>ok</button>');
  });

  it('título h3 quando pedido', () => {
    expect(renderToStaticMarkup(<CardHeader titulo="t" nivel={3} />)).toContain('<h3');
  });
});
