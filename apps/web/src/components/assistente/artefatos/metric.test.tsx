import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { METRIC } from '@/lib/assistente/__fixtures__/chat';
import { ArtefatoMetric } from './metric';

describe('ArtefatoMetric', () => {
  it('valor, variação neutra, comparações e recorte', () => {
    const html = renderToStaticMarkup(
      <ArtefatoMetric artefato={METRIC} recorte={{ periodo: 'out/2026' }} destino="/painel" />,
    );
    expect(html).toContain('Gasto com diesel');
    expect(html).toContain('R$ 12.345,67');
    expect(html).toContain('+12,5%');
    expect(html).toContain('data-variant="neutro"');
    expect(html).toContain('+12,5% vs setembro');
    expect(html).toContain('Meta');
    expect(html).toContain('R$ 10.000,00');
    expect(html).toContain('out/2026');
  });

  it('sem variação: subtítulo no destaque; valor vazio vira travessão', () => {
    const html = renderToStaticMarkup(
      <ArtefatoMetric
        artefato={{ kind: 'metric', title: 'Nota', subtitle: 'Sinop', value: null, unit: 'pontos' }}
        recorte={{ periodo: null }}
        destino={null}
      />,
    );
    expect(html).toContain('—');
    expect(html).toContain('Sinop');
    expect(html).not.toContain('data-slot="card-action"');
  });

  it('queda fica como "desce"', () => {
    const html = renderToStaticMarkup(
      <ArtefatoMetric
        artefato={{ ...METRIC, change: { value: -3, unit: 'percentual', label: '' } }}
        recorte={{ periodo: null }}
        destino={null}
      />,
    );
    expect(html).toContain('-3%');
  });
});
