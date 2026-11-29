import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/dashboards/acoes', () => ({ criarDashboardAcao: vi.fn() }));

const { NovoDashboard } = await import('./novo-dashboard');

describe('NovoDashboard', () => {
  it('campo com rótulo, limite de 60 e botão Criar', () => {
    const html = renderToStaticMarkup(<NovoDashboard />);
    expect(html).toContain('Novo dashboard');
    expect(html).toContain('maxLength="60"');
    expect(html).toContain('required');
    expect(html).toContain('Criar');
    expect(html).toContain('h-11');
  });
});
