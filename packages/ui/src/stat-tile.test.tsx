import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StatTile } from './stat-tile';

describe('StatTile', () => {
  it('mostra rótulo, valor e variação com tom', () => {
    const html = renderToStaticMarkup(
      <StatTile rotulo="Checklists em dia" valor="84%" variacao="↑ 31 pp" tom="sucesso" />,
    );
    expect(html).toContain('Checklists em dia');
    expect(html).toContain('84%');
    expect(html).toContain('text-sucesso');
  });

  it('sem variação não renderiza a linha', () => {
    const html = renderToStaticMarkup(<StatTile rotulo="a" valor="1" />);
    expect(html.match(/<span/g)).toHaveLength(2);
  });
});
