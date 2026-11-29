import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AbasNav } from './abas-nav';

const itens = [
  { id: 'a', rotulo: 'Linha do tempo', href: '?aba=a' },
  { id: 'b', rotulo: 'Manutenção', href: '?aba=b' },
];

describe('AbasNav', () => {
  it('marca a aba ativa com aria-current e alvo de 44 px', () => {
    const html = renderToStaticMarkup(<AbasNav itens={itens} ativo="b" rotulo="Seções" />);
    expect(html).toContain('aria-label="Seções"');
    expect(html).toContain('min-h-11');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-current="page"[^>]*>Manutenção/);
  });

  it('aceita Link customizado', () => {
    const Link = ({ href, children }: { href: string; children?: React.ReactNode }) => (
      <i data-href={href}>{children}</i>
    );
    const html = renderToStaticMarkup(<AbasNav itens={itens} ativo="a" rotulo="x" Link={Link} />);
    expect(html).toContain('<i data-href="?aba=a">Linha do tempo</i>');
  });
});
