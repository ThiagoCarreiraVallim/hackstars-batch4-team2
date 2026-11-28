import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { sessaoDeClaims, sessaoSimulada } from '@/lib/sessao';

vi.mock('@/lib/acoes-demo', () => ({ trocarPapelDemo: vi.fn() }));
const { TopoGestao } = await import('./topo-gestao');

describe('TopoGestao', () => {
  it('sessão simulada mostra troca de papel', () => {
    const html = renderToStaticMarkup(
      <TopoGestao sessao={sessaoSimulada('gestao_frota', {})} filiais={20} />,
    );
    expect(html).toContain('Todas (20)');
    expect(html).toContain('Ana Ribeiro');
    expect(html).toContain('Papel (demo)');
    expect(html).toContain('Administrador de TI');
  });

  it('sessão real não mostra troca de papel', () => {
    const html = renderToStaticMarkup(
      <TopoGestao sessao={sessaoDeClaims({ name: 'Ana', roles: ['diretoria'] })} filiais={20} />,
    );
    expect(html).not.toContain('Papel (demo)');
    expect(html).toContain('Diretoria · via Logto');
  });
});
