import { describe, expect, it } from 'vitest';
import { artefatoSchema, VISUAIS_GRAFICO, type ArtefatoDe } from '../artefatos';
import {
  MAX_FATIAS,
  ROTULO_OUTROS,
  ROTULO_VISUAL,
  VISUAIS_SERIES,
  agruparFatias,
  categoriasDoGrafico,
  quantasSeries,
  somaFazSentido,
  visuaisPermitidos,
  visualEfetivo,
  visualPadrao,
} from './visual-grafico';

const barras = (
  rotulos: string[],
  extra: Partial<ArtefatoDe<'bars'>> = {},
  valor = (i: number) => (i + 1) * 100,
): ArtefatoDe<'bars'> => ({
  kind: 'bars',
  title: 'Gasto por unidade',
  unit: 'centavos',
  bars: rotulos.map((label, i) => ({ label, value: valor(i) })),
  ...extra,
});

const FILIAIS = ['Sinop', 'Sorriso', 'Lucas'];

const serie: ArtefatoDe<'series'> = {
  kind: 'series',
  title: 'Consumo',
  unit: 'litros',
  points: [
    { x: '2026-09', value: 10 },
    { x: '2026-10', value: 12 },
    { x: '2026-11', value: null },
  ],
};

const empilhadas: ArtefatoDe<'bars'> = {
  kind: 'bars',
  title: 'Gastos',
  unit: 'centavos',
  series: ['Combustível', 'Manutenção'],
  bars: [
    { label: 'Sinop', value: 100, series: 'Combustível' },
    { label: 'Sinop', value: 50, series: 'Manutenção' },
    { label: 'Sorriso', value: 80, series: 'Combustível' },
  ],
};

describe('campo visual no artefato', () => {
  it('bars e series aceitam um tipo da lista e recusam o resto', () => {
    expect(artefatoSchema.parse({ ...barras(FILIAIS), visual: 'pizza' })).toMatchObject({
      visual: 'pizza',
    });
    expect(artefatoSchema.parse({ ...serie, visual: 'area' })).toMatchObject({ visual: 'area' });
    expect(artefatoSchema.safeParse({ ...barras(FILIAIS), visual: 'bolha' }).success).toBe(false);
    // ausente continua válido (os artefatos do /mcp seguem sem `visual`)
    expect(artefatoSchema.parse(barras(FILIAIS))).not.toHaveProperty('visual');
  });

  it('todo tipo tem rótulo e a lista do tempo é um recorte da lista toda', () => {
    expect(Object.keys(ROTULO_VISUAL).sort()).toEqual([...VISUAIS_GRAFICO].sort());
    expect(VISUAIS_SERIES.every((v) => VISUAIS_GRAFICO.includes(v))).toBe(true);
  });
});

describe('séries e categorias', () => {
  it('uma série sem nome; várias pela lista e pelos itens', () => {
    expect(quantasSeries(barras(FILIAIS))).toBe(1);
    expect(quantasSeries(empilhadas)).toBe(2);
    expect(
      quantasSeries({
        ...empilhadas,
        series: undefined,
        bars: [
          { label: 'A', value: 1 },
          { label: 'A', value: 2, series: 'X' },
        ],
      }),
    ).toBe(2);
    expect(categoriasDoGrafico(empilhadas)).toEqual(['Sinop', 'Sorriso']);
    expect(categoriasDoGrafico(serie)).toEqual(['2026-09', '2026-10', '2026-11']);
  });
});

describe('visualPadrao', () => {
  it('linha no tempo; barras em pé ou deitadas', () => {
    expect(visualPadrao(serie)).toBe('linha');
    expect(visualPadrao(barras(FILIAIS))).toBe('barras');
    expect(visualPadrao(barras(['A', 'B', 'C', 'D', 'E', 'F', 'G']))).toBe('barras_horizontais');
    expect(visualPadrao(barras(['AM Sinop Matriz Norte']))).toBe('barras_horizontais');
  });
});

describe('visuaisPermitidos', () => {
  it('bars de uma série em moeda: tudo menos empilhado', () => {
    expect(visuaisPermitidos(barras(FILIAIS))).toEqual([
      'barras',
      'barras_horizontais',
      'linha',
      'area',
      'pizza',
      'donut',
      'radar',
      'radial',
    ]);
  });

  it('series (tempo) só tem os tipos de evolução', () => {
    expect(visuaisPermitidos(serie)).toEqual(['barras', 'linha', 'area']);
    const duas: ArtefatoDe<'series'> = {
      ...serie,
      points: [
        { x: '2026-09', value: 1, series: 'Diesel' },
        { x: '2026-09', value: 2, series: 'Gasolina' },
      ],
    };
    expect(visuaisPermitidos(duas)).toEqual([...VISUAIS_SERIES]);
  });

  it('pizza, donut e radial pedem uma série só e valores sem negativo', () => {
    const p = visuaisPermitidos(empilhadas);
    expect(p).toContain('barras_empilhadas');
    expect(p).toContain('area_empilhada');
    expect(p).not.toContain('pizza');
    expect(p).not.toContain('donut');
    expect(p).not.toContain('radial');
    const negativo = barras(FILIAIS, {}, (i) => (i === 0 ? -5 : 10));
    expect(visuaisPermitidos(negativo)).not.toContain('pizza');
    expect(visuaisPermitidos(negativo)).not.toContain('radial');
    const zerado = barras(FILIAIS, {}, () => 0);
    expect(visuaisPermitidos(zerado)).not.toContain('donut');
  });

  it('pizza só quando a soma é um todo', () => {
    const media = barras(FILIAIS, { unit: 'km_por_litro' }, () => 9.5);
    expect(visuaisPermitidos(media)).not.toContain('pizza');
    expect(visuaisPermitidos(media)).toContain('radial');
    const fecha = barras(FILIAIS, { unit: 'percentual' }, (i) => [50, 30, 20][i]!);
    expect(visuaisPermitidos(fecha)).toContain('pizza');
    const naoFecha = barras(FILIAIS, { unit: 'percentual' }, () => 80);
    expect(visuaisPermitidos(naoFecha)).not.toContain('pizza');
  });

  it('radial até 8 anéis; radar de 3 a 12 categorias', () => {
    const nove = barras(Array.from({ length: MAX_FATIAS + 1 }, (_, i) => `U${i}`));
    expect(visuaisPermitidos(nove)).not.toContain('radial');
    expect(visuaisPermitidos(nove)).toContain('pizza');
    expect(visuaisPermitidos(barras(['A', 'B']))).not.toContain('radar');
    const treze = barras(Array.from({ length: 13 }, (_, i) => `U${i}`));
    expect(visuaisPermitidos(treze)).not.toContain('radar');
  });

  it('sem dado: só o padrão', () => {
    expect(visuaisPermitidos(barras([]))).toEqual(['barras']);
    expect(visuaisPermitidos({ ...serie, points: [] })).toEqual(['linha']);
  });
});

describe('visualEfetivo', () => {
  it('usa o pedido que cabe e cai no padrão quando não cabe', () => {
    expect(visualEfetivo({ ...barras(FILIAIS), visual: 'donut' })).toBe('donut');
    expect(visualEfetivo(barras(FILIAIS), 'radar')).toBe('radar');
    // pizza com 2 séries e radar com 2 categorias caem no padrão sem quebrar
    expect(visualEfetivo({ ...empilhadas, visual: 'pizza' })).toBe('barras');
    expect(visualEfetivo(barras(['A', 'B']), 'radar')).toBe('barras');
    // pizza no eixo do tempo não existe
    expect(visualEfetivo(serie, 'pizza')).toBe('linha');
    expect(visualEfetivo(serie, null)).toBe('linha');
  });
});

describe('somaFazSentido', () => {
  it('moeda, litros, km, quantidade e dias somam; médias e pontos não', () => {
    expect(somaFazSentido('centavos', [1, 2])).toBe(true);
    expect(somaFazSentido('dias', [1])).toBe(true);
    expect(somaFazSentido('pontos', [80, 70])).toBe(false);
    expect(somaFazSentido('centavos_por_litro', [600])).toBe(false);
    expect(somaFazSentido('percentual', [33.3, 33.3, 33.4])).toBe(true);
  });
});

describe('agruparFatias', () => {
  it('maiores primeiro; até o limite fica como veio', () => {
    expect(
      agruparFatias([
        { rotulo: 'A', valor: 1 },
        { rotulo: 'B', valor: 3 },
        { rotulo: 'C', valor: null },
      ]),
    ).toEqual([
      { rotulo: 'B', valor: 3 },
      { rotulo: 'A', valor: 1 },
    ]);
  });

  it('passou do limite: as menores somam em "Outros"', () => {
    const fatias = Array.from({ length: 10 }, (_, i) => ({ rotulo: `U${i}`, valor: i + 1 }));
    const g = agruparFatias(fatias);
    expect(g).toHaveLength(MAX_FATIAS);
    expect(g[0]).toEqual({ rotulo: 'U9', valor: 10 });
    expect(g.at(-1)).toEqual({ rotulo: ROTULO_OUTROS, valor: 1 + 2 + 3, outros: 3 });
    expect(agruparFatias(fatias, 3).at(-1)).toMatchObject({ valor: 36, outros: 8 });
  });
});
