import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LinkPadrao } from './link';

describe('LinkPadrao', () => {
  it('renderiza <a> com href e aria-current', () => {
    const html = renderToStaticMarkup(
      <LinkPadrao href="/painel" aria-current="page">
        Painel
      </LinkPadrao>,
    );
    expect(html).toBe('<a href="/painel" aria-current="page">Painel</a>');
  });
});
