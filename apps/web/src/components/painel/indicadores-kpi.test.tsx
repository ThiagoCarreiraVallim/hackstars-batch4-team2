import type { LinkComponent } from '@frota/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dadosFixture } from '@/lib/painel/__fixtures__/dados';
import { cadeia, kpisResumo } from '@/lib/painel/kpis';
import { CadeiaGastos, LinhaKpis } from './indicadores-kpi';

const Link: LinkComponent = ({ children, ...p }) => <a {...p}>{children}</a>;

describe('CadeiaGastos e LinhaKpis', () => {
  it('cadeia com =, +, delta, % do total, link e destaque', () => {
    const html = renderToStaticMarkup(
      <CadeiaGastos
        elos={cadeia(dadosFixture())}
        destaque="combustivel"
        href={(i) => `/gastos/${i}`}
        Link={Link}
      />,
    );
    expect(html).toContain('Gasto total = Combustível + Manutenção + Locação');
    expect(html).toContain('href="/gastos/locacao"');
    expect(html).toContain('+50 %');
    expect(html).toContain('75% do total');
    expect(html).toContain('sem período anterior');
    expect(html).toMatch(/href="\/gastos\/combustivel" aria-current="page"/);
    expect(html.match(/>\+</g)).toHaveLength(2);
  });

  it('linha de KPIs', () => {
    const html = renderToStaticMarkup(
      <LinhaKpis kpis={kpisResumo(dadosFixture())} rotulo="Resumo" />,
    );
    expect(html).toContain('Gasto com combustível');
    expect(html).toContain('Tentativas bloqueadas');
    expect(html).toContain('text-critico');
  });
});
