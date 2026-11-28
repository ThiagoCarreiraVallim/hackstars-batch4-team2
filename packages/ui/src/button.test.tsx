import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Button, buttonClassName } from './button';

describe('Button', () => {
  it('renderiza variante primária com alvo de toque de 44 px', () => {
    const html = renderToStaticMarkup(<Button>Salvar</Button>);
    expect(html).toContain('type="button"');
    expect(html).toContain('bg-primary');
    expect(html).toContain('min-h-11');
    expect(html).toContain('>Salvar<');
  });

  it('aceita variante, type e classes extras', () => {
    const html = renderToStaticMarkup(
      <Button variant="accent" type="submit" className="w-full">
        Entrar
      </Button>,
    );
    expect(html).toContain('type="submit"');
    expect(html).toContain('bg-accent');
    expect(html).toContain('w-full');
  });

  it('buttonClassName serve para links estilizados como botão', () => {
    expect(buttonClassName('ghost')).toContain('border-border');
  });
});
