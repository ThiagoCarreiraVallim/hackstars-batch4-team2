import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/dashboards/acoes', () => ({
  fixarNoPainelAcao: vi.fn(),
  meusDashboardsAcao: vi.fn(),
}));

const { FixarNoPainel } = await import('./fixar-no-painel');

describe('FixarNoPainel', () => {
  it('botão com ícone, alvo de toque de 44 px no celular, diálogo fechado', () => {
    const html = renderToStaticMarkup(
      <FixarNoPainel consulta={{ ferramenta: 'nota_da_frota', argumentos: {}, titulo: 'Nota' }} />,
    );
    expect(html).toContain('Fixar no painel');
    expect(html).toContain('h-11 sm:h-9');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).not.toContain('Título do widget');
  });
});
