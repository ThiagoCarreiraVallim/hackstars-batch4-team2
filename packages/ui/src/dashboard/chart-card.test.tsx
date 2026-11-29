import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ChartCard } from './chart-card';

describe('ChartCard', () => {
  it('título, descrição, slot do gráfico, Detalhar e rodapé', () => {
    const html = renderToStaticMarkup(
      <ChartCard
        titulo="Custo por mês"
        descricao="Últimos 6 meses"
        detalhar={{ href: '/fechamento' }}
        rodape="Fonte: Prime"
        simulado
      >
        <div id="grafico" />
      </ChartCard>,
    );
    expect(html).toContain('<h2>Custo por mês</h2>');
    expect(html).toContain('Últimos 6 meses');
    expect(html).toContain('<div id="grafico"></div>');
    expect(html).toMatch(/<a[^>]*href="\/fechamento"[^>]*>Detalhar/);
    expect(html).toContain('Fonte: Prime');
    expect(html).toContain('simulado');
  });

  it('visões com href viram links com a ativa marcada', () => {
    const html = renderToStaticMarkup(
      <ChartCard
        titulo="x"
        visao="ano"
        visoes={[
          { valor: 'mes', rotulo: 'Mês', href: '?v=mes' },
          { valor: 'ano', rotulo: 'Ano', href: '?v=ano' },
        ]}
      >
        <span />
      </ChartCard>,
    );
    expect(html).toContain('aria-label="Visão do gráfico"');
    expect(html).toMatch(/href="\?v=ano"[^>]*aria-current="page"/);
    expect(html.match(/aria-current/g)).toHaveLength(1);
  });

  it('visões sem href e com callback usam ToggleGroup e Select', () => {
    const html = renderToStaticMarkup(
      <ChartCard
        titulo="x"
        visao="custo"
        onVisaoChange={() => {}}
        visoes={[
          { valor: 'custo', rotulo: 'Custo' },
          { valor: 'litros', rotulo: 'Litros' },
        ]}
        acoes={<button>exportar</button>}
      >
        <span />
      </ChartCard>,
    );
    expect(html).toContain('data-slot="toggle-group"');
    expect(html).toContain('data-slot="select-trigger"');
    expect(html).toContain('<button>exportar</button>');
  });

  it('sem ações não renderiza CardAction', () => {
    const html = renderToStaticMarkup(
      <ChartCard titulo="x">
        <span />
      </ChartCard>,
    );
    expect(html).not.toContain('data-slot="card-action"');
  });
});
