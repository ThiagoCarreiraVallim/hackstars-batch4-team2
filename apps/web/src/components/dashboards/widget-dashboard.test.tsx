import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NOMES_VAZIOS } from '@/lib/assistente/destino';
import { DADOS, W_BLOQUEIOS, W_GASTO, W_RANKING } from '@/lib/dashboards/__fixtures__/dashboards';
import { WidgetDashboard } from './widget-dashboard';

const render = (props: Partial<Parameters<typeof WidgetDashboard>[0]> = {}) =>
  renderToStaticMarkup(
    <WidgetDashboard
      widget={W_GASTO}
      dados={DADOS}
      permitidos={['/painel', '/painel/economia', '/bloqueios']}
      nomes={NOMES_VAZIOS}
      {...props}
    />,
  );

describe('WidgetDashboard', () => {
  it('desenha o cartão do assistente com o título do widget e o "Abrir no painel"', () => {
    const html = render();
    expect(html).toContain('aria-label="Diesel do mês"');
    expect(html).toContain('Diesel do mês');
    expect(html).toContain('R$ 12.345,67');
    expect(html).toContain('href="/painel/economia?de=2026-10&amp;ate=2026-10"');
    expect(html).not.toContain('alca-widget');
  });

  it('gráfico de barras', () => {
    const html = render({ widget: W_BLOQUEIOS });
    expect(html).toContain('Bloqueios por unidade');
    expect(html).toContain('Ver como tabela');
  });

  it('tipo de gráfico salvo no widget (#134): desenha com ele e o seletor marca o tipo', () => {
    const html = render({ widget: W_BLOQUEIOS, onVisual: () => {}, gravandoVisual: true });
    expect(html).toContain('aria-label="Tipo de gráfico"');
    expect(html).toMatch(/aria-checked="true"[^>]*aria-label="Donut"/);
    // gravando: o seletor fica travado
    expect(html).toMatch(
      /role="radiogroup"[^>]*data-disabled=""|data-disabled=""[^>]*role="radio"/,
    );
  });

  it('erro e sem dados viram aviso, sem número', () => {
    expect(render({ widget: W_RANKING })).toContain('Seu perfil não vê esta consulta.');
    expect(render({ dados: null })).toContain('Sem dados agora. Use Atualizar.');
  });

  it('edição: alça de arrastar e botão de remover com rótulo', () => {
    const html = render({ editando: true, onRemover: () => {} });
    expect(html).toContain('alca-widget');
    expect(html).toContain('aria-label="Remover Diesel do mês"');
    expect(html).toContain('size-11');
    expect(render({ editando: true })).not.toContain('Remover');
  });
});
