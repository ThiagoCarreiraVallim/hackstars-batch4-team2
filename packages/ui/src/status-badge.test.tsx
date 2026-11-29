import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StatusBadge, TOM_TEXTO } from './status-badge';

describe('StatusBadge', () => {
  it('usa a variante do Badge pelo tom e mantém o texto', () => {
    const html = renderToStaticMarkup(<StatusBadge tom="critico">Bloqueado</StatusBadge>);
    expect(html).toContain('data-variant="critico"');
    expect(html).toContain('text-critico');
    expect(html).toContain('Bloqueado');
  });

  it('sucesso vira a variante ok', () => {
    expect(renderToStaticMarkup(<StatusBadge tom="sucesso">Em dia</StatusBadge>)).toContain(
      'data-variant="ok"',
    );
  });

  it('sugestão de IA tem borda tracejada e ícone decorativo', () => {
    const html = renderToStaticMarkup(<StatusBadge tom="ia">Sugestão IA</StatusBadge>);
    expect(html).toContain('border-dashed');
    expect(html).toContain('aria-hidden="true"');
  });

  it('padrão é neutro', () => {
    expect(renderToStaticMarkup(<StatusBadge>x</StatusBadge>)).toContain('text-muted-foreground');
    expect(TOM_TEXTO.sucesso).toBe('text-ok');
  });
});
