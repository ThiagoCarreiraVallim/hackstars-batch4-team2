import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MobileShell } from './mobile-shell';

describe('MobileShell', () => {
  it('renderiza topo e navegação inferior com item ativo', () => {
    const html = renderToStaticMarkup(
      <MobileShell
        titulo="Frota 360"
        extra={<span>sem sinal</span>}
        ativo="/campo"
        nav={[
          { href: '/campo', rotulo: 'Início', icone: '⌂' },
          { href: '/campo/chamado', rotulo: 'Chamados' },
        ]}
      >
        <p>oi</p>
      </MobileShell>,
    );
    expect(html).toContain('Frota 360');
    expect(html).toContain('aria-label="Navegação do campo"');
    expect(html).toContain('repeat(2, minmax(0, 1fr))');
    expect(html).toContain('min-h-16');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toContain('pb-24');
  });

  it('sem navegação não reserva espaço', () => {
    const html = renderToStaticMarkup(<MobileShell titulo="x">y</MobileShell>);
    expect(html).not.toContain('<nav');
    expect(html).not.toContain('pb-24');
  });
});
