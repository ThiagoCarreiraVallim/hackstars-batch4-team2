import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { compararOrcado, type OrcadoRealizado } from '@/lib/relatorios/tela';
import { OrcadoRealizadoCard } from './orcado-realizado';

const v = (previsto: number, realizado: number) =>
  compararOrcado({ previsto, realizado, apurado: previsto });

const DADOS: OrcadoRealizado = {
  ano: 2026,
  rotuloPeriodo: 'jan/26 a nov/26',
  linhas: [
    { area: 'Serviços', combustivel: v(1_000, 1_100), locacao: v(500, 500), manutencao: v(0, 0) },
  ],
  total: {
    combustivel: v(1_000, 1_100),
    locacao: v(500, 500),
    manutencao: v(0, 0),
    geral: v(1_500, 1_600),
  },
};

describe('OrcadoRealizadoCard', () => {
  it('áreas × grupos com desvio, % da meta e total', () => {
    const html = renderToStaticMarkup(<OrcadoRealizadoCard dados={DADOS} />);
    for (const t of [
      'Orçado × realizado · jan/26 a nov/26',
      'Serviços',
      'Combustível',
      'Locação',
      'Manutenção',
      'Acima da meta',
      'Total',
      '110%',
      '—',
    ])
      expect(html).toContain(t);
  });

  it('sem orçamento no período: estado vazio', () => {
    const html = renderToStaticMarkup(<OrcadoRealizadoCard dados={{ ...DADOS, linhas: [] }} />);
    expect(html).toContain('Sem orçamento no período.');
  });
});
