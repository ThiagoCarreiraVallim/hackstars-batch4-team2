import type { LinkComponent } from '@frota/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dadosFixture } from '@/lib/painel/__fixtures__/dados';
import type { ContextoPainel } from '@/lib/painel/visoes';
import {
  SecaoEmpresas,
  SecaoKpisBloqueios,
  SecaoKpisResumo,
  SecaoSetor,
  SecaoUnidade,
  secaoWidget,
} from './secoes';

const Link: LinkComponent = ({ children, ...p }) => <a {...p}>{children}</a>;
const ctx: ContextoPainel = { dados: dadosFixture(), local: 'empresa', busca: {} };
const props = { ctx, Link, ancora: 'x' };

describe('seções do painel', () => {
  it('resumo, empresas, unidade, setor e bloqueios', () => {
    expect(renderToStaticMarkup(<SecaoKpisResumo {...props} />)).toContain('Abastecimentos');
    expect(renderToStaticMarkup(<SecaoEmpresas {...props} />)).toContain('base completa do Prime');
    expect(
      renderToStaticMarkup(
        <SecaoEmpresas {...props} ctx={{ ...ctx, dados: dadosFixture({ empresas: null }) }} />,
      ),
    ).toBe('');
    expect(renderToStaticMarkup(<SecaoUnidade {...props} />)).toContain('As 17 maiores');
    expect(renderToStaticMarkup(<SecaoSetor {...props} />)).toContain('Gasto por setor');
    expect(renderToStaticMarkup(<SecaoKpisBloqueios {...props} />)).toContain('Principal motivo');
  });

  it('seção de widget', () => {
    const Secao = secaoWidget('locacao');
    expect(Secao.displayName).toBe('SecaoWidget(locacao)');
    const html = renderToStaticMarkup(<Secao {...props} ancora="locacao" />);
    expect(html).toContain('Locação');
    expect(html).toContain('#locacao');
  });
});
