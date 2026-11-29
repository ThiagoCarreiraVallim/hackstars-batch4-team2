import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Secao, SecaoCabecalho } from './secao';

describe('Secao', () => {
  it('renderiza como section com o visual de card do shadcn', () => {
    const html = renderToStaticMarkup(<Secao aria-label="x">conteúdo</Secao>);
    expect(html).toMatch(/^<section/);
    expect(html).toContain('data-slot="card"');
    expect(html).toContain('rounded-xl border bg-card p-6');
  });

  it('aceita outra tag e classe que vence o padding', () => {
    const html = renderToStaticMarkup(
      <Secao as="article" className="px-5">
        a
      </Secao>,
    );
    expect(html).toMatch(/^<article/);
    expect(html).toContain('px-5');
  });

  it('cabeçalho com título, descrição e ação', () => {
    const html = renderToStaticMarkup(
      <SecaoCabecalho titulo="Saúde dos dados" descricao="novembro" acao={<button>ok</button>} />,
    );
    expect(html).toContain('<h2');
    expect(html).toContain('Saúde dos dados');
    expect(html).toContain('novembro');
    expect(html).toContain('<button>ok</button>');
  });

  it('título h3 quando pedido', () => {
    expect(renderToStaticMarkup(<SecaoCabecalho titulo="t" nivel={3} />)).toContain('<h3');
  });
});
