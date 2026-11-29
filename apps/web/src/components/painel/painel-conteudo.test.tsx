import type { LinkComponent } from '@frota/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dadosFixture } from '@/lib/painel/__fixtures__/dados';
import { secoesVisiveis } from '@/lib/painel/secoes';
import type { ContextoPainel } from '@/lib/painel/visoes';
import { PainelConteudo } from './painel-conteudo';

const Link: LinkComponent = ({ children, ...p }) => <a {...p}>{children}</a>;
const ctx: ContextoPainel = { dados: dadosFixture(), local: 'empresa', busca: {} };
const rede = secoesVisiveis(['gestao_frota'], false);

describe('PainelConteudo', () => {
  it('cadeia, qnav, abas (com Economia de preço) e as seções do resumo', () => {
    const html = renderToStaticMarkup(
      <PainelConteudo ctx={ctx} aba="resumo" secoes={rede} Link={Link} />,
    );
    expect(html).toContain('Gasto total = Combustível + Manutenção + Locação');
    expect(html).toContain('aria-label="Seções do painel"');
    for (const s of ['Gasto total', 'Combustível', 'Manutenção', 'Locação', 'Bloqueios'])
      expect(html).toContain(`>${s}<`);
    expect(html).toContain('href="/painel?aba=gasto#combustivel"');
    expect(html).toContain('href="/painel?aba=bloqueios#bloqueios"');
    expect(html).toContain('Economia de preço');
    expect(html).toContain('href="/painel/economia"');
    expect(html).toContain('id="empresas"');
    expect(html).toContain('Gasto por unidade');
  });

  it('aba Gasto com os 4 widgets; aba Bloqueios; Economia em breve', () => {
    const gasto = renderToStaticMarkup(
      <PainelConteudo ctx={ctx} aba="gasto" secoes={rede} Link={Link} />,
    );
    for (const id of ['total', 'combustivel', 'manutencao', 'locacao'])
      expect(gasto).toContain(`id="${id}"`);
    const bloq = renderToStaticMarkup(
      <PainelConteudo ctx={ctx} aba="bloqueios" secoes={rede} Link={Link} />,
    );
    expect(bloq).toContain('Média por mês');
    expect(bloq).toContain('id="bloqueios"');
    const eco = renderToStaticMarkup(
      <PainelConteudo ctx={ctx} aba="economia" secoes={rede} Link={Link} />,
    );
    expect(eco).toContain('Em breve');
  });

  it('gestor de filial não vê a comparação entre empresas; período sem dados = vazio', () => {
    const filial = secoesVisiveis(['gestor_filial'], true);
    const html = renderToStaticMarkup(
      <PainelConteudo ctx={ctx} aba="resumo" secoes={filial} Link={Link} />,
    );
    expect(html).not.toContain('base completa do Prime');
    const vazio: ContextoPainel = {
      ...ctx,
      dados: dadosFixture({
        gastos: {
          linhas: [],
          origem: { combustivel: 'prime', manutencao: 'simulado', locacao: 'simulado' },
        },
        bloqueios: { linhas: [] },
      }),
    };
    expect(
      renderToStaticMarkup(<PainelConteudo ctx={vazio} aba="gasto" secoes={rede} Link={Link} />),
    ).toContain('Sem gastos no período escolhido.');
  });
});
