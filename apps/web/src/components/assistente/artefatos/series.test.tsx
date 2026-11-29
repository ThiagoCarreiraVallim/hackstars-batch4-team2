import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SERIES } from '@/lib/assistente/__fixtures__/chat';
import { ArtefatoSeries } from './series';

describe('ArtefatoSeries', () => {
  it('linha com tabela alternativa por mês', () => {
    const html = renderToStaticMarkup(
      <ArtefatoSeries artefato={SERIES} recorte={{ periodo: null }} destino="/painel" />,
    );
    expect(html).toContain('aria-label="Gasto mês a mês"');
    expect(html).toContain('set/2026');
    expect(html).toContain('R$ 3.000,00');
  });

  it('sem pontos: aviso', () => {
    const html = renderToStaticMarkup(
      <ArtefatoSeries
        artefato={{ ...SERIES, points: [] }}
        recorte={{ periodo: null }}
        destino={null}
      />,
    );
    expect(html).toContain('Nada no período.');
  });

  it('muitos pontos: avisa que mostra os mais recentes', () => {
    const points = Array.from({ length: 62 }, (_, i) => ({
      x: `${2000 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`,
      value: i,
    }));
    const html = renderToStaticMarkup(
      <ArtefatoSeries
        artefato={{ ...SERIES, unit: 'km', points }}
        recorte={{ periodo: null }}
        destino={null}
      />,
    );
    expect(html).toContain('60 pontos mais recentes');
  });
});
