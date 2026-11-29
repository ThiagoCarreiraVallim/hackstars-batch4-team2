import { ROTULO_VISUAL, type ArtefatoDe, type VisualGrafico } from '@frota/domain';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BARS, SERIES } from '@/lib/assistente/__fixtures__/chat';
import { dadosDasBarras, dadosDaSerie } from '@/lib/assistente/graficos';
import { GraficoArtefato, ICONE_VISUAL, SeletorVisual, notaDoGrafico } from './grafico';

const recorte = { periodo: 'out/2026' };

// recharts avisa no console quando mede 0 px no servidor; não é erro do componente
let warn: ReturnType<typeof vi.spyOn>;
beforeAll(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterAll(() => warn.mockRestore());

const TRES: ArtefatoDe<'bars'> = {
  ...BARS,
  bars: [
    { label: 'Sinop', value: 500000 },
    { label: 'Sorriso', value: 250050 },
    { label: 'Lucas', value: 100000 },
  ],
};

const DUAS_SERIES: ArtefatoDe<'bars'> = {
  ...BARS,
  series: ['Combustível', 'Manutenção'],
  bars: [
    { label: 'Sinop', value: 100, series: 'Combustível' },
    { label: 'Sinop', value: 50, series: 'Manutenção' },
    { label: 'Sorriso', value: 80, series: 'Combustível' },
  ],
};

/** O tipo marcado no seletor (rótulo do botão com aria-checked). */
const marcado = (html: string) => /aria-checked="true"[^>]*aria-label="([^"]+)"/.exec(html)?.[1];

const render = (a: ArtefatoDe<'bars'> | ArtefatoDe<'series'>) =>
  renderToStaticMarkup(<GraficoArtefato artefato={a} recorte={recorte} destino={null} />);

describe('GraficoArtefato', () => {
  it.each<VisualGrafico>([
    'barras',
    'barras_horizontais',
    'linha',
    'area',
    'pizza',
    'donut',
    'radar',
    'radial',
  ])('bars em %s: gráfico acessível, seletor e tabela', (visual) => {
    const html = render({ ...TRES, visual });
    expect(html).toContain('aria-label="Gasto por unidade"');
    expect(html).toContain('aria-label="Tipo de gráfico"');
    expect(html).toContain('Ver como tabela');
    expect(html).toContain('R$ 2.500,50');
    // o tipo escolhido fica marcado no seletor
    expect(marcado(html)).toBe(ROTULO_VISUAL[visual]);
  });

  it('empilhado com duas séries; pizza pedida com duas séries cai em barras', () => {
    expect(render({ ...DUAS_SERIES, visual: 'barras_empilhadas' })).toContain(
      'aria-label="Barras empilhadas"',
    );
    const html = render({ ...DUAS_SERIES, visual: 'pizza' });
    expect(html).not.toContain('aria-label="Pizza"');
    expect(marcado(html)).toBe('Barras');
  });

  it('series: área empilhada não aparece com uma série só', () => {
    const html = render({ ...SERIES, visual: 'area' });
    expect(html).toContain('aria-label="Gasto mês a mês"');
    expect(html).toContain('aria-label="Área"');
    expect(html).not.toContain('aria-label="Área empilhada"');
    expect(html).not.toContain('aria-label="Pizza"');
  });

  it('sem dado: aviso, sem seletor nem tabela', () => {
    const html = render({ ...BARS, bars: [] });
    expect(html).toContain('Nada no período.');
    expect(html).not.toContain('Tipo de gráfico');
    expect(html).not.toContain('Ver como tabela');
  });

  it('nota do artefato e do corte no rodapé', () => {
    const bars = Array.from({ length: 25 }, (_, i) => ({ label: `Unidade ${i}`, value: i * 100 }));
    const html = render({ ...BARS, bars, note: 'Dados simulados.' });
    expect(html).toContain('Dados simulados. O gráfico mostra 20; a tabela tem todas.');
  });
});

describe('notaDoGrafico', () => {
  it('pizza com mais de 8 fatias avisa o "Outros"; série cortada avisa os recentes', () => {
    const bars = Array.from({ length: 10 }, (_, i) => ({ label: `U${i}`, value: i + 1 }));
    const a = { ...BARS, bars };
    expect(notaDoGrafico(a, 'pizza', dadosDasBarras(a))).toBe(
      '“Outros” soma 3 categorias; a tabela tem todas.',
    );
    expect(notaDoGrafico(TRES, 'donut', dadosDasBarras(TRES))).toBeNull();
    expect(notaDoGrafico(TRES, 'barras', dadosDasBarras(TRES))).toBeNull();
    const points = Array.from({ length: 62 }, (_, i) => ({
      x: `${2000 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`,
      value: i,
    }));
    const s = { ...SERIES, points };
    expect(notaDoGrafico(s, 'linha', dadosDaSerie(s))).toBe(
      'O gráfico mostra os 60 pontos mais recentes.',
    );
  });
});

describe('SeletorVisual', () => {
  it('um tipo só: sem seletor; cada tipo tem ícone', () => {
    expect(
      renderToStaticMarkup(
        <SeletorVisual permitidos={['linha']} valor="linha" onChange={() => {}} />,
      ),
    ).toBe('');
    const html = renderToStaticMarkup(
      <SeletorVisual
        permitidos={['barras', 'pizza']}
        valor="pizza"
        onChange={() => {}}
        desligado
      />,
    );
    expect(html).toContain('title="Pizza"');
    expect(html).toContain('size-11');
    expect(Object.keys(ICONE_VISUAL)).toHaveLength(10);
  });
});
