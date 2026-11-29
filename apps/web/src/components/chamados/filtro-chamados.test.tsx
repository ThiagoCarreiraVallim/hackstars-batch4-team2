import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => '/chamados',
  useSearchParams: () => new URLSearchParams('atrasados=1'),
}));

import { FiltroChamados, queryComFiltro } from './filtro-chamados';

describe('queryComFiltro', () => {
  it('grava o filtro, remove com "todos" e zera o ver mais', () => {
    expect(queryComFiltro('atrasados=1&mais=2', 'filial', 'f1')).toBe('atrasados=1&filial=f1');
    expect(queryComFiltro('filial=f1&departamento=d1', 'filial', 'todos')).toBe('departamento=d1');
    expect(queryComFiltro('', 'departamento', '')).toBe('');
  });
});

describe('FiltroChamados', () => {
  it('selects de filial e departamento, sem período, com as ações à direita', () => {
    const html = renderToStaticMarkup(
      <FiltroChamados
        filiais={[{ valor: 'f1', rotulo: 'Filial Teste' }]}
        departamentos={[{ valor: 'd1', rotulo: 'Agro' }]}
        filial="f1"
        acoes={<a href="/chamados?atrasados=1">Só atrasados</a>}
      />,
    );
    expect(html).toContain('role="search"');
    expect(html).toContain('Filial');
    expect(html).toContain('Departamento');
    expect(html).not.toContain('Período');
    expect(html).toContain('Só atrasados');
  });
});
