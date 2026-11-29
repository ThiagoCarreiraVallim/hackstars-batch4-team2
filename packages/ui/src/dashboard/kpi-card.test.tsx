import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { KpiCard } from './kpi-card';

describe('KpiCard', () => {
  it('mostra rótulo, valor com tabular-nums, delta e rodapé', () => {
    const html = renderToStaticMarkup(
      <KpiCard
        rotulo="Custo do mês"
        valor="R$ 48,2 mil"
        delta={{
          valor: '+12,5%',
          direcao: 'sobe',
          tom: 'critico',
          descricao: 'alta sobre outubro',
        }}
        destaque="Acima do orçado"
        tom="critico"
        rodape="Prime · há 2 h"
        icone={<svg />}
      />,
    );
    expect(html).toContain('data-slot="card"');
    expect(html).toContain('Custo do mês');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('R$ 48,2 mil');
    expect(html).toContain('data-variant="critico"');
    expect(html).toContain('+12,5%');
    expect(html).toContain('<span class="sr-only">alta sobre outubro</span>');
    expect(html).toContain('text-critico');
    expect(html).toContain('Prime · há 2 h');
  });

  it('tom do delta sai da direção quando não informado', () => {
    expect(
      renderToStaticMarkup(
        <KpiCard rotulo="a" valor="1" delta={{ valor: '+1', direcao: 'sobe' }} />,
      ),
    ).toContain('data-variant="ok"');
    expect(
      renderToStaticMarkup(
        <KpiCard rotulo="a" valor="1" delta={{ valor: '-1', direcao: 'desce' }} />,
      ),
    ).toContain('data-variant="critico"');
    expect(
      renderToStaticMarkup(
        <KpiCard rotulo="a" valor="1" delta={{ valor: '0', direcao: 'estavel' }} />,
      ),
    ).toContain('data-variant="neutro"');
  });

  it('sem delta nem rodapé, só cabeçalho', () => {
    const html = renderToStaticMarkup(<KpiCard rotulo="Veículos" valor={130} />);
    expect(html).not.toContain('data-slot="card-action"');
    expect(html).not.toContain('data-slot="card-footer"');
  });
});
