import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
const { ErroIndicadores, EsqueletoPainel } = await import('./estados');

describe('estados do painel', () => {
  it('erro da API com botão de tentar de novo', () => {
    const html = renderToStaticMarkup(<ErroIndicadores />);
    expect(html).toContain('role="alert"');
    expect(html).toContain('Não foi possível carregar os indicadores. Tente de novo.');
    expect(html).toContain('Tentar de novo');
  });

  it('carregando com Skeleton nos cards', () => {
    const html = renderToStaticMarkup(<EsqueletoPainel graficos={2} />);
    expect(html).toContain('aria-busy="true"');
    expect(html.match(/data-slot="skeleton"/g)!.length).toBe(1 + 4 + 2 * 2);
  });
});
