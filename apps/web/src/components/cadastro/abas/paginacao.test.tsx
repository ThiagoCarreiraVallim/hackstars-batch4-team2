import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Paginacao } from './paginacao';

const href = (p: number) => `/cadastro?aba=pessoas&pagina=${p}`;

describe('Paginacao', () => {
  it('uma página só: nada', () => {
    expect(
      renderToStaticMarkup(<Paginacao pagina={1} total={10} porPagina={25} href={href} />),
    ).toBe('');
  });
  it('meio da lista: os dois links e "Página X de Y"', () => {
    const html = renderToStaticMarkup(
      <Paginacao pagina={2} total={60} porPagina={25} href={href} />,
    );
    expect(html).toContain('Página 2 de 3');
    expect(html).toContain('href="/cadastro?aba=pessoas&amp;pagina=1"');
    expect(html).toContain('href="/cadastro?aba=pessoas&amp;pagina=3"');
  });
  it('última página: "Próximas" desligado', () => {
    const html = renderToStaticMarkup(
      <Paginacao pagina={3} total={60} porPagina={25} href={href} />,
    );
    expect(html).not.toContain('pagina=4');
  });
});
