import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from './status-badge';

describe('StatusBadge', () => {
  it('usa o tom e mantém o texto', () => {
    const html = renderToStaticMarkup(<StatusBadge tom="critico">Bloqueado</StatusBadge>);
    expect(html).toContain('text-critico');
    expect(html).toContain('Bloqueado');
  });

  it('sugestão de IA tem borda tracejada e ícone decorativo', () => {
    const html = renderToStaticMarkup(<StatusBadge tom="ia">Sugestão IA</StatusBadge>);
    expect(html).toContain('border-dashed');
    expect(html).toContain('aria-hidden="true"');
  });

  it('padrão é neutro', () => {
    expect(renderToStaticMarkup(<StatusBadge>x</StatusBadge>)).toContain('text-muted');
  });
});
