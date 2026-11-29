import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EsqueletoResultado, EsqueletoVisao } from './esqueleto-visao';

describe('esqueletos da visão', () => {
  it('resultado: Skeleton do gráfico e da tabela', () => {
    const html = renderToStaticMarkup(<EsqueletoResultado />);
    expect(html).toContain('aria-busy="true"');
    expect(html.match(/data-slot="skeleton"/g)).toHaveLength(3);
  });

  it('página inteira', () => {
    const html = renderToStaticMarkup(<EsqueletoVisao />);
    expect(html).toContain('Carregando a visão personalizada');
    expect(html.match(/data-slot="skeleton"/g)).toHaveLength(6);
  });
});
