import type { ArtefatoDe } from '@frota/domain';
import { describe, expect, it } from 'vitest';
import {
  LADO,
  caber,
  escaparXml,
  gerarPng,
  gruposDasBarras,
  pngDoSvg,
  svgGrafico,
  type MetaGrafico,
} from './grafico';

const META: MetaGrafico = {
  recorte: 'Unidade AM Sinop',
  geradoEm: new Date('2026-11-20T15:00:00Z'),
  fonte: 'FrotAI, sistema de gestão da frota',
};

/** Dados sintéticos (simulados). */
const GASTOS: ArtefatoDe<'bars'> = {
  kind: 'bars',
  title: 'Gastos <por> unidade & setor',
  subtitle: 'Total R$ 4.501,50',
  period: { from: '2026-10', to: '2026-10' },
  unit: 'centavos',
  series: ['Combustível', 'Manutenção'],
  simulado: true,
  bars: [
    { label: 'Sinop', value: 300000, series: 'Combustível' },
    { label: 'Sinop', value: 100000, series: 'Manutenção' },
    { label: 'Sorriso', value: 50150, series: 'Combustível' },
  ],
};

/** Largura e altura do IHDR (bytes 16 a 23 do PNG). */
const dimensoes = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)];
const ASSINATURA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe('svgGrafico', () => {
  it('barras empilhadas com título escapado, período, recorte, legenda e fonte', () => {
    const svg = svgGrafico(GASTOS, META);
    expect(svg).toContain(`width="${LADO}" height="${LADO}"`);
    expect(svg).toContain('Gastos &lt;por&gt; unidade &amp; setor');
    expect(svg).toContain('10/2026 · Unidade AM Sinop');
    expect(svg).toContain('Total R$ 4.501,50');
    expect(svg).toContain('R$ 4.000,00');
    expect(svg).toContain('Combustível');
    expect(svg).toContain('Manutenção');
    expect(svg).toContain('dados simulados');
    expect(svg).toContain('Fonte: FrotAI, sistema de gestão da frota · gerado em 20/11/2026 11:00');
    expect(svg.match(/class="barra"/g)).toHaveLength(3);
    expect(svg).toContain('FrotAI');
  });

  it('séries viram linhas com eixo de meses', () => {
    const svg = svgGrafico(
      {
        kind: 'series',
        title: 'Gasto mês a mês',
        unit: 'centavos',
        points: [
          { x: '2026-08', value: 1000 },
          { x: '2026-09', value: 3000 },
          { x: '2026-10', value: null },
        ],
      },
      META,
    );
    expect(svg).toContain('class="linha"');
    expect(svg).toContain('08/2026');
    expect(svg).toContain('R$ 30,00');
  });

  it('várias séries de pontos e um ponto só', () => {
    const svg = svgGrafico(
      {
        kind: 'series',
        title: 'Por categoria',
        unit: 'quantidade',
        series: ['A', 'B'],
        points: [
          { x: '2026-09', value: 1, series: 'A' },
          { x: '2026-09', value: 2, series: 'B' },
        ],
      },
      META,
    );
    expect(svg.match(/class="linha"/g)).toHaveLength(2);
  });

  it('sem dados mostra o aviso', () => {
    const vazio = svgGrafico({ ...GASTOS, bars: [] }, META);
    expect(vazio).toContain('Sem dados neste período e recorte.');
    const semPontos = svgGrafico({ kind: 'series', title: 'X', unit: 'km', points: [] }, META);
    expect(semPontos).toContain('Sem dados');
  });
});

describe('gruposDasBarras', () => {
  it('tipo pedido (#134) não muda o PNG: pizza sai nas mesmas barras', () => {
    expect(svgGrafico({ ...GASTOS, visual: 'pizza' }, META)).toBe(svgGrafico(GASTOS, META));
  });

  it('mais de 10 grupos: 9 maiores e "Outros"', () => {
    const bars = Array.from({ length: 14 }, (_, i) => ({ label: `Placa ${i}`, value: i + 1 }));
    const grupos = gruposDasBarras({ kind: 'bars', title: 'x', unit: 'quantidade', bars });
    expect(grupos).toHaveLength(10);
    expect(grupos[0]!.rotulo).toBe('Placa 13');
    expect(grupos.at(-1)).toMatchObject({ rotulo: 'Outros (5)', total: 1 + 2 + 3 + 4 + 5 });
  });

  it('meses em ordem cronológica, sem "Outros"', () => {
    const grupos = gruposDasBarras({
      kind: 'bars',
      title: 'x',
      unit: 'quantidade',
      bars: [
        { label: '2026-10', value: 1 },
        { label: '2026-08', value: 9 },
      ],
    });
    expect(grupos.map((g) => g.rotulo)).toEqual(['2026-08', '2026-10']);
  });
});

describe('PNG', () => {
  it('gera PNG 1080×1080 válido', () => {
    const png = gerarPng(GASTOS, META);
    expect(png.subarray(0, 8).equals(ASSINATURA_PNG)).toBe(true);
    expect(png.subarray(12, 16).toString('latin1')).toBe('IHDR');
    expect(dimensoes(png)).toEqual([1080, 1080]);
    expect(png.length).toBeGreaterThan(5000);
  });

  it('pngDoSvg rasteriza qualquer SVG no lado fixo', () => {
    const png = pngDoSvg('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
    expect(dimensoes(png)).toEqual([1080, 1080]);
  });
});

describe('texto', () => {
  it('escapa XML e corta o que não cabe', () => {
    expect(escaparXml(`a<b>&"'`)).toBe('a&lt;b&gt;&amp;&quot;&apos;');
    expect(caber('curto', 500, 20)).toBe('curto');
    expect(caber('x'.repeat(100), 100, 20)).toMatch(/…$/);
    expect(caber('x'.repeat(100), 100, 20).length).toBeLessThan(100);
  });
});
