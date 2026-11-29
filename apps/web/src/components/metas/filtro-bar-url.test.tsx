import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/metas',
  useSearchParams: () => new URLSearchParams('periodo=3m'),
}));

const { FiltroBarUrl, novaConsulta } = await import('./filtro-bar-url');

describe('FiltroBarUrl', () => {
  it('nova query: aplica, tira "todas" e o mês ao trocar de período; não mexe no filtro global', () => {
    expect(novaConsulta('periodo=3m', 'cidade', 'Alfa')).toBe('periodo=3m&cidade=Alfa');
    expect(novaConsulta('cidade=Alfa', 'cidade', 'todos')).toBe('');
    expect(novaConsulta('mes=2026-10&periodo=mes', 'periodo', '6m')).toBe('periodo=6m');
    expect(novaConsulta('filial_id=f1&empresa=e1', 'cidade', 'Alfa')).toBe(
      'filial_id=f1&empresa=e1&cidade=Alfa',
    );
  });

  it('renderiza a FiltroBar com os selects', () => {
    const html = renderToStaticMarkup(
      <FiltroBarUrl
        periodo="3m"
        filtros={[{ chave: 'cidade', rotulo: 'Cidade', opcoes: [{ valor: 'a', rotulo: 'A' }] }]}
      />,
    );
    expect(html).toContain('Período');
    expect(html).toContain('Cidade');
  });
});
