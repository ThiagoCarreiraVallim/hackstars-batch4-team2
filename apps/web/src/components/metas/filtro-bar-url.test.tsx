import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/metas',
  useSearchParams: () => new URLSearchParams('periodo=3m'),
}));

const { FiltroBarUrl, novaConsulta } = await import('./filtro-bar-url');

describe('FiltroBarUrl', () => {
  it('nova query: aplica, tira "todas", o mês e a filial quando a empresa muda', () => {
    expect(novaConsulta('periodo=3m', 'filial', 'f1')).toBe('periodo=3m&filial=f1');
    expect(novaConsulta('filial=f1', 'filial', 'todos')).toBe('');
    expect(novaConsulta('mes=2026-10&periodo=mes', 'periodo', '6m')).toBe('periodo=6m');
    expect(novaConsulta('filial=f1', 'empresa', 'e1')).toBe('empresa=e1');
  });

  it('renderiza a FiltroBar com os selects', () => {
    const html = renderToStaticMarkup(
      <FiltroBarUrl
        periodo="3m"
        filtros={[{ chave: 'empresa', rotulo: 'Empresa', opcoes: [{ valor: 'e1', rotulo: 'A' }] }]}
      />,
    );
    expect(html).toContain('Período');
    expect(html).toContain('Empresa');
  });
});
