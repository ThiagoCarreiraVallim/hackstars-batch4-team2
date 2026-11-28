import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Tabs } from './tabs';

const itens = [
  { id: 'a', rotulo: 'Linha do tempo', href: '?aba=a' },
  { id: 'b', rotulo: 'Manutenção', href: '?aba=b' },
];

describe('Tabs', () => {
  it('marca a aba ativa com aria-current e alvo de 44 px', () => {
    const html = renderToStaticMarkup(<Tabs itens={itens} ativo="b" rotulo="Seções" />);
    expect(html).toContain('aria-label="Seções"');
    expect(html).toContain('min-h-11');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-current="page"[^>]*>Manutenção/);
  });

  it('aceita Link customizado', () => {
    const Link = ({ href, children }: { href: string; children?: React.ReactNode }) => (
      <i data-href={href}>{children}</i>
    );
    const html = renderToStaticMarkup(<Tabs itens={itens} ativo="a" rotulo="x" Link={Link} />);
    expect(html).toContain('<i data-href="?aba=a">Linha do tempo</i>');
  });
});
