import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Carregando } from './carregando';

describe('Carregando', () => {
  it('um esqueleto por card pedido', () => {
    const tres = renderToStaticMarkup(<Carregando />);
    const um = renderToStaticMarkup(<Carregando cards={1} />);
    expect(tres.length).toBeGreaterThan(um.length);
    expect(um).toContain('Carregando…');
  });
});
