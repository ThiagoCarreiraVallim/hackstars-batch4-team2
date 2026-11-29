import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MetaRow } from './meta-row';

describe('MetaRow', () => {
  it('nome, sub-texto, badge "% da meta" e a risca da meta', () => {
    const html = renderToStaticMarkup(
      <MetaRow rotulo="Gasto com combustível" detalhe="850 L de meta 900 L" pct={94} />,
    );
    expect(html).toContain('Gasto com combustível');
    expect(html).toContain('850 L de meta 900 L');
    expect(html).toContain('94% da meta');
    expect(html).toContain('bg-ok-suave');
    expect(html).toContain('role="meter"');
    expect(html).toContain('left:83.33');
  });

  it('cores: atenção até 105 %, crítico acima; sem meta', () => {
    expect(renderToStaticMarkup(<MetaRow rotulo="x" detalhe="" pct={104} />)).toContain(
      'bg-atencao-suave',
    );
    const critico = renderToStaticMarkup(<MetaRow rotulo="x" detalhe="" pct={150} />);
    expect(critico).toContain('bg-critico-suave');
    expect(critico).toContain('width:100%');
    expect(renderToStaticMarkup(<MetaRow rotulo="x" detalhe="" pct={null} />)).toContain(
      'sem meta',
    );
  });
});
