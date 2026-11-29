import { renderToStaticMarkup } from 'react-dom/server';
import type * as Rgl from 'react-grid-layout';
import { describe, expect, it, vi } from 'vitest';
import { NOMES_VAZIOS } from '@/lib/assistente/destino';
import { DADOS, DASHBOARD } from '@/lib/dashboards/__fixtures__/dashboards';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('@/lib/dashboards/acoes', () => ({
  salvarPosicoesAcao: vi.fn(),
  removerWidgetAcao: vi.fn(),
}));

// largura medida pelo hook do react-grid-layout (null = ainda não mediu, como no SSR)
let largura: number | null = null;
vi.mock('react-grid-layout', async (original) => {
  const real = await original<typeof Rgl>();
  return {
    ...real,
    useContainerWidth: () => ({
      width: largura ?? 1280,
      mounted: largura !== null,
      containerRef: { current: null },
      measureWidth: () => {},
    }),
  };
});

const { GradeDashboard } = await import('./grade-dashboard');

describe('GradeDashboard', () => {
  it('antes de medir a largura (SSR e celular): uma coluna, na ordem da grade', () => {
    const embaixo = {
      ...DASHBOARD.widgets[0]!,
      id: 'x',
      titulo: 'Último',
      posicao: { x: 0, y: 30, w: 3, h: 4 },
    };
    const html = renderToStaticMarkup(
      <GradeDashboard
        dashboardId={DASHBOARD.id}
        widgets={[embaixo, ...DASHBOARD.widgets]}
        dados={DADOS}
        permitidos={['/painel']}
        nomes={NOMES_VAZIOS}
      />,
    );
    expect(html).toContain('<ol aria-label="Widgets" class="flex flex-col gap-4">');
    const ordem = ['Diesel do mês', 'Bloqueios por unidade', 'Ranking', 'Último'].map((t) =>
      html.indexOf(`aria-label="${t}"`),
    );
    expect(ordem.every((i) => i >= 0)).toBe(true);
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem);
    expect(html).not.toContain('react-grid-layout');
  });

  it('modo de edição mostra as alças', () => {
    const html = renderToStaticMarkup(
      <GradeDashboard
        dashboardId={DASHBOARD.id}
        widgets={DASHBOARD.widgets}
        dados={DADOS}
        permitidos={[]}
        nomes={NOMES_VAZIOS}
        editando
      />,
    );
    expect(html.match(/alca-widget/g)).toHaveLength(3);
    expect(html).toContain('aria-label="Remover Ranking"');
  });

  it('1440 px: grade de 12 colunas com cada widget; 390 px: uma coluna', () => {
    const render = () =>
      renderToStaticMarkup(
        <GradeDashboard
          dashboardId={DASHBOARD.id}
          widgets={DASHBOARD.widgets}
          dados={DADOS}
          permitidos={[]}
          nomes={NOMES_VAZIOS}
        />,
      );
    largura = 1440;
    const grade = render();
    expect(grade).toContain('react-grid-layout');
    expect(grade.match(/react-grid-item/g)?.length).toBeGreaterThanOrEqual(3);
    expect(grade).toContain('Diesel do mês');
    expect(grade).not.toContain('aria-label="Widgets"');
    // fora do modo de edição, nada de alça nem de redimensionar
    expect(grade).not.toContain('alca-widget');
    expect(grade).toContain('react-resizable-hide');
    largura = 390;
    expect(render()).toContain('<ol aria-label="Widgets"');
    largura = null;
  });
});
