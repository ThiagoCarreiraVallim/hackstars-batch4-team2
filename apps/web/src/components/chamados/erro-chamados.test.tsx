import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { ErroChamados } from './erro-chamados';

describe('ErroChamados', () => {
  it('cartão de erro com o motivo e o botão "Tentar de novo"', () => {
    const html = renderToStaticMarkup(
      <ErroChamados mensagem="Não foi possível falar com a API. Ela está no ar?" />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('Não foi possível carregar os chamados.');
    expect(html).toContain('Ela está no ar?');
    expect(html).toContain('>Tentar de novo</button>');
  });

  it('aceita outro título (aba de ordens de serviço)', () => {
    const html = renderToStaticMarkup(<ErroChamados mensagem="x" titulo="Sem as OS." />);
    expect(html).toContain('Sem as OS.');
    expect(html).not.toContain('os chamados');
  });
});
