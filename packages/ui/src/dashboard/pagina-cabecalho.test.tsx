import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PaginaCabecalho } from './pagina-cabecalho';

describe('PaginaCabecalho', () => {
  it('mostra h1 de 28 px, subtítulo e ações', () => {
    const html = renderToStaticMarkup(
      <PaginaCabecalho
        titulo="Painel da frota"
        subtitulo="130 veículos"
        acoes={<button>a</button>}
      />,
    );
    expect(html).toContain('<h1');
    expect(html).toContain('text-[28px]');
    expect(html).toContain('130 veículos');
    expect(html).toContain('<button>a</button>');
  });

  it('só o título', () => {
    const html = renderToStaticMarkup(<PaginaCabecalho titulo="Veículos" />);
    expect(html).not.toContain('<p');
  });
});
