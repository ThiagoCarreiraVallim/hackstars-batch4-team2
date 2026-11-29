import type { LinkComponent } from '@frota/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AGORA, EMP_A, dadosFixture } from '@/lib/painel/__fixtures__/dados';
import { periodoDe } from '@/lib/painel/periodo';
import type { ContextoPainel } from '@/lib/painel/visoes';
import { DetalheBloqueios, DetalheGastos } from './detalhes';

const Link: LinkComponent = ({ children, ...p }) => <a {...p}>{children}</a>;
const ctx: ContextoPainel = {
  dados: dadosFixture(),
  local: 'empresa',
  busca: { de: '2025-11', ate: '2026-10' },
};
const umMes: ContextoPainel = {
  ...ctx,
  dados: dadosFixture({ periodo: periodoDe({ de: '2026-10', ate: '2026-10' }, AGORA) }),
};

describe('detalhe dos gastos', () => {
  it('voltar, cadeia destacada, todas as visões e o pivô por mês com drill', () => {
    const html = renderToStaticMarkup(
      <DetalheGastos ctx={ctx} indicador="combustivel" Link={Link} />,
    );
    expect(html).toContain('← Voltar ao painel');
    expect(html).toContain('href="/painel?de=2025-11&amp;ate=2026-10"');
    expect(html).toMatch(/aria-current="page"/);
    for (const v of ['Por combustível', 'Mês a mês por combustível', 'Litros', 'Por empresa'])
      expect(html).toContain(`Combustível: ${v}`);
    expect(html).toContain('Combustível por empresa');
    expect(html).toContain('As 25 maiores');
    expect(html).toContain(
      `href="/gastos/combustivel?de=2025-11&amp;ate=2026-10&amp;empresa=${EMP_A}"`,
    );
    expect(html).toContain('href="/gastos/combustivel?de=2026-10&amp;ate=2026-10"');
  });

  it('um mês: colunas pela segunda dimensão; vazio', () => {
    const html = renderToStaticMarkup(<DetalheGastos ctx={umMes} indicador="total" Link={Link} />);
    expect(html).toContain('>Combustível<');
    expect(html).toContain('>Manutenção<');
    for (const ind of ['manutencao', 'locacao', 'combustivel'] as const) {
      expect(
        renderToStaticMarkup(<DetalheGastos ctx={umMes} indicador={ind} Link={Link} />),
      ).toContain('Total');
    }
    const vazio = {
      ...ctx,
      dados: dadosFixture({ gastos: { linhas: [], origem: ctx.dados.gastos.origem } }),
    };
    expect(
      renderToStaticMarkup(<DetalheGastos ctx={vazio} indicador="total" Link={Link} />),
    ).toContain('Sem gastos no período escolhido.');
  });
});

describe('detalhe dos bloqueios', () => {
  it('KPIs, visões e pivô; um mês = colunas por regra; vazio', () => {
    const html = renderToStaticMarkup(
      <DetalheBloqueios ctx={ctx} filtros={{ empresa: [] }} Link={Link} />,
    );
    expect(html).toContain('Bloqueios no período');
    expect(html).toContain('Regra que mais bloqueia');
    expect(html).toContain('Média por filial');
    expect(html).toContain('Bloqueios: Por veículo');
    expect(html).toContain('Bloqueios por empresa');
    const mes = renderToStaticMarkup(
      <DetalheBloqueios ctx={umMes} filtros={{ empresa: [] }} Link={Link} />,
    );
    expect(mes).toContain('>Média de km/l fora da faixa do veículo<');
    const vazio = { ...ctx, dados: dadosFixture({ bloqueios: { linhas: [] } }) };
    expect(
      renderToStaticMarkup(<DetalheBloqueios ctx={vazio} filtros={{ empresa: [] }} Link={Link} />),
    ).toContain('Nenhum bloqueio no período.');
  });
});
