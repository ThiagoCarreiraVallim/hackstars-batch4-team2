import type { LinkComponent } from '@frota/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dadosFixture } from '@/lib/painel/__fixtures__/dados';
import { visoesDoWidget, type ContextoPainel } from '@/lib/painel/visoes';
import { CardVisao, WidgetPainel } from './widget-painel';

const Link: LinkComponent = ({ children, ...p }) => <a {...p}>{children}</a>;
const ctx: ContextoPainel = {
  dados: dadosFixture(),
  local: 'empresa',
  busca: { aba: 'gasto', v_total: 'composicao' },
};

describe('WidgetPainel', () => {
  it('seletor de visões por link, visão da URL ativa, detalhar, sem aviso de simulado', () => {
    const html = renderToStaticMarkup(
      <WidgetPainel widget="total" ctx={ctx} caminho="/painel" ancora="total" Link={Link} />,
    );
    expect(html).toContain('Gasto total');
    expect(html).toContain('href="/painel?aba=gasto&amp;v_total=mes_tipo#total"');
    expect(html).toMatch(/aria-current="page"[^>]*>Composição</);
    expect(html).toContain('href="/gastos/total"');
    expect(html).not.toContain('simulad');
  });

  it('bloqueios leva ao detalhe da tela de bloqueios', () => {
    const html = renderToStaticMarkup(
      <WidgetPainel
        widget="bloqueios"
        ctx={ctx}
        caminho="/painel"
        ancora="bloqueios"
        Link={Link}
      />,
    );
    expect(html).toContain('href="/bloqueios"');
  });

  it('CardVisao: uma visão aberta, sem seletor', () => {
    const v = visoesDoWidget('manutencao', ctx)[0]!;
    const html = renderToStaticMarkup(
      <CardVisao
        titulo="Manutenção: Própria × locada"
        visao={v}
        ctx={ctx}
        widget="manutencao"
        Link={Link}
      />,
    );
    expect(html).toContain('Manutenção: Própria × locada');
    expect(html).not.toContain('aria-label="Visão do gráfico"');
    expect(html).not.toContain('simulad');
  });
});
