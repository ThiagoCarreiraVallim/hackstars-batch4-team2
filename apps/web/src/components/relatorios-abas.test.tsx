import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AbaBloqueios, AbaFiliais, AbaGastos, AbaMetas } from './relatorios-abas';

const ORIGEM = {
  combustivel: 'prime' as const,
  manutencao: 'planilha' as const,
  locacao: 'simulado' as const,
};

describe('abas do relatório', () => {
  it('gastos: KPIs por categoria e origem; vazio sem gasto', () => {
    const html = renderToStaticMarkup(
      <AbaGastos
        rotuloPeriodo="nov/26"
        dados={{
          total: { combustivel: 1_000, manutencao: 500, locacao: 500, gasto: 2_000 },
          serie: [
            {
              mes: '2026-11',
              rotulo: 'nov/26',
              combustivel: 1_000,
              manutencao: 500,
              locacao: 500,
              gasto: 2_000,
            },
          ],
          origem: ORIGEM,
        }}
      />,
    );
    for (const t of [
      'Gasto total',
      'Combustível',
      '50% do total',
      'Evolução do gasto',
      'planilha do cliente',
    ])
      expect(html).toContain(t);
    const vazio = renderToStaticMarkup(
      <AbaGastos
        rotuloPeriodo="nov/26"
        dados={{
          total: { combustivel: 0, manutencao: 0, locacao: 0, gasto: 0 },
          serie: [],
          origem: ORIGEM,
        }}
      />,
    );
    expect(vazio).toContain('Sem dados no período.');
    expect(html).not.toContain('exemplo');
    expect(html).not.toContain('simulado');
  });

  it('filiais: tabela e vazio', () => {
    const html = renderToStaticMarkup(
      <AbaFiliais
        linhas={[
          {
            filialId: 'f1',
            filial: 'Sinop',
            combustivel: 100,
            manutencao: 0,
            locacao: 0,
            gasto: 100,
          },
        ]}
      />,
    );
    expect(html).toContain('Comparativo por filial');
    expect(html).toContain('Sinop');
    expect(renderToStaticMarkup(<AbaFiliais linhas={[]} />)).toContain('Sem dados no período.');
  });

  it('metas: % da meta por filial e vazio', () => {
    const html = renderToStaticMarkup(
      <AbaMetas
        linhas={[
          {
            filialId: 'f1',
            filial: 'AMZ Sinop',
            empresa: 'Amazônia',
            cidade: 'Sinop',
            pct: {
              combustivel: 98,
              manutencao: 110,
              custoKm: null,
              checklists: 92,
              metaChecklist: 90,
              porTipo: {},
            },
          },
        ]}
      />,
    );
    for (const t of ['Metas e resultados por filial', 'Sinop', '98%', '110%', '—', '92%'])
      expect(html).toContain(t);
    expect(renderToStaticMarkup(<AbaMetas linhas={[]} />)).toContain('Sem dados no período.');
  });

  it('bloqueios: indicadores, por veículo e motivo; vazio', () => {
    const html = renderToStaticMarkup(
      <AbaBloqueios
        rotuloPeriodo="nov/26"
        dados={{
          total: 8,
          veiculos: 2,
          porMotivo: [{ motivo: 'Cota estourada', total: 5 }],
          porVeiculo: [{ placa: 'RAB2C34', filial: 'Sinop', total: 5 }],
        }}
      />,
    );
    for (const t of ['Tentativas recusadas', 'Cota estourada', 'RAB-2C34', 'Por motivo'])
      expect(html).toContain(t);
    const vazio = renderToStaticMarkup(
      <AbaBloqueios
        rotuloPeriodo="nov/26"
        dados={{ total: 0, veiculos: 0, porMotivo: [], porVeiculo: [] }}
      />,
    );
    expect(vazio).toContain('Nenhum bloqueio neste período.');
  });
});
