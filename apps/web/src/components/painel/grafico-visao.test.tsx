import type { LinkComponent } from '@frota/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Visao } from '@/lib/painel/visoes';
import { GraficoVisao } from './grafico-visao';

const Link: LinkComponent = ({ children, ...p }) => <a {...p}>{children}</a>;
const render = (v: Visao) =>
  renderToStaticMarkup(<GraficoVisao visao={v} rotulo="Teste" Link={Link} />);
const config = { a: { label: 'A', color: 'var(--chart-1)' } };
const dados = [{ mes: 'jan/26', a: 1 }];

describe('GraficoVisao', () => {
  it('vazio mostra o estado vazio', () => {
    const html = renderToStaticMarkup(
      <GraficoVisao
        visao={{ valor: 'x', rotulo: 'X', vazio: true, grafico: { tipo: 'cards', cards: [] } }}
        rotulo="Teste"
        Link={Link}
        vazio="Nenhum bloqueio no período."
      />,
    );
    expect(html).toContain('Nenhum bloqueio no período.');
  });

  it('cards com variação e link', () => {
    const html = render({
      valor: 'geral',
      rotulo: 'Geral',
      vazio: false,
      grafico: {
        tipo: 'cards',
        cards: [
          {
            rotulo: 'Combustível',
            valor: 'R$ 10',
            href: '/gastos/combustivel',
            variacao: { texto: '▲ +5 %', tom: 'critico', delta: null },
          },
          { rotulo: 'Diesel', valor: 'R$ 5', detalhe: '10 L' },
        ],
      },
    });
    expect(html).toContain('href="/gastos/combustivel"');
    expect(html).toContain('▲ +5 %');
    expect(html).toContain('text-critico');
    expect(html).toContain('10 L');
  });

  it('cada tipo de gráfico e os links de drill', () => {
    const tipos: Visao['grafico'][] = [
      { tipo: 'barras', dados, config, series: ['a'], formato: 'moeda', mesParcial: 'jan/26' },
      {
        tipo: 'horizontais',
        dados: [{ rotulo: 'X', valor: 1 }],
        config: { valor: config.a },
        series: ['valor'],
        formato: 'numero',
      },
      { tipo: 'linha', dados, config, series: ['a'], formato: 'litros' },
      { tipo: 'area', dados, config, series: ['a'], formato: 'moeda' },
      {
        tipo: 'donut',
        dados: [{ c: 'a', v: 1 }],
        config,
        chaveNome: 'c',
        chaveValor: 'v',
        formato: 'moeda',
        rotuloTotal: 'total',
      },
    ];
    for (const grafico of tipos) {
      const html = render({
        valor: 'v',
        rotulo: 'V',
        vazio: false,
        grafico,
        drill: [{ rotulo: 'jan/26', href: '/x?de=2026-01' }],
      });
      expect(html).toContain('aria-label="Teste"');
      expect(html).toContain('href="/x?de=2026-01"');
    }
    expect(render({ valor: 'v', rotulo: 'V', vazio: false, grafico: tipos[0]! })).toContain(
      'mês parcial',
    );
  });
});
