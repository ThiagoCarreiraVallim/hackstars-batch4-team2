import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ORIGEM_ROTULOS, OrigemBadge } from './origem-badge';

describe('OrigemBadge', () => {
  it('mostra origem e atualidade', () => {
    const html = renderToStaticMarkup(<OrigemBadge origem="prime" atualizado="há 12 min" />);
    expect(html).toContain('Prime API');
    expect(html).toContain('há 12 min');
  });

  it('sugestão de IA usa borda tracejada', () => {
    expect(renderToStaticMarkup(<OrigemBadge origem="ia" />)).toContain('border-dashed');
  });

  it('expõe os rótulos', () => {
    expect(ORIGEM_ROTULOS.mobi7).toBe('CSV Mobi7');
    expect(ORIGEM_ROTULOS.manual).toBe('Manual');
  });
});
