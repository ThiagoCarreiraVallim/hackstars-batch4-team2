// Que tipos de gráfico cabem num artefato `bars` ou `series` (#134) e qual vale de fato. O
// modelo ou a pessoa pedem um tipo (`visual`); estas regras decidem se ele faz sentido com os
// dados e, se não, caem no padrão de hoje (barras, barras deitadas ou linha). Nada aqui mexe
// nos números: o canal desenha os mesmos valores que a ferramenta devolveu.
//
// Espelho mínimo em `apps/agent/agent/analitico/artefatos.py` (`visuais_permitidos`).
import {
  VISUAIS_GRAFICO,
  type ArtefatoDe,
  type UnidadeArtefato,
  type VisualGrafico,
} from '../artefatos';

export type ArtefatoGrafico = ArtefatoDe<'bars'> | ArtefatoDe<'series'>;

/** Eixo de tempo (`series`): só os tipos que mostram evolução. */
export const VISUAIS_SERIES = [
  'barras',
  'barras_empilhadas',
  'linha',
  'area',
  'area_empilhada',
] as const satisfies readonly VisualGrafico[];

/** Fatias de pizza/donut e anéis do radial. Na pizza, além disso o resto vira "Outros". */
export const MAX_FATIAS = 8;
export const MIN_RADAR = 3;
export const MAX_RADAR = 12;
export const ROTULO_OUTROS = 'Outros';
/** Barras deitadas quando há mais categorias que isto ou rótulo maior que `MAX_ROTULO_EM_PE`. */
export const MAX_BARRAS_EM_PE = 6;
export const MAX_ROTULO_EM_PE = 12;

/** Nome curto de cada tipo (seletor do cartão e texto para leitor de tela). */
export const ROTULO_VISUAL: Record<VisualGrafico, string> = {
  barras: 'Barras',
  barras_horizontais: 'Barras horizontais',
  barras_empilhadas: 'Barras empilhadas',
  linha: 'Linha',
  area: 'Área',
  area_empilhada: 'Área empilhada',
  pizza: 'Pizza',
  donut: 'Donut',
  radar: 'Radar',
  radial: 'Radial',
};

/** Unidades em que a soma das partes é um total de verdade (pizza = partes de um todo). */
const UNIDADES_SOMAVEIS: readonly UnidadeArtefato[] = [
  'centavos',
  'litros',
  'km',
  'quantidade',
  'dias',
];

interface Item {
  categoria: string;
  valor: number | null;
  serie?: string;
}

function itens(a: ArtefatoGrafico): Item[] {
  return a.kind === 'bars'
    ? a.bars.map((b) => ({ categoria: b.label, valor: b.value, serie: b.series }))
    : a.points.map((p) => ({ categoria: p.x, valor: p.value, serie: p.series }));
}

/** Quantas séries o gráfico desenha (a mesma conta de `lib/assistente/graficos.ts` da web). */
export function quantasSeries(a: ArtefatoGrafico): number {
  const lista = itens(a);
  if (!a.series?.length && !lista.some((i) => i.serie)) return 1;
  return new Set([...(a.series ?? []), ...lista.map((i) => i.serie ?? a.title)]).size;
}

export function categoriasDoGrafico(a: ArtefatoGrafico): string[] {
  return [...new Set(itens(a).map((i) => i.categoria))];
}

/** Pizza e donut: a soma precisa ser um todo (moeda, litros, km...) ou percentuais que fecham 100. */
export function somaFazSentido(unidade: UnidadeArtefato, valores: readonly number[]): boolean {
  if (UNIDADES_SOMAVEIS.includes(unidade)) return true;
  if (unidade !== 'percentual') return false;
  const soma = valores.reduce((t, v) => t + v, 0);
  return Math.abs(soma - 100) <= 1;
}

/** O padrão de hoje: linha no tempo; barras, deitadas quando são muitas ou de rótulo longo. */
export function visualPadrao(a: ArtefatoGrafico): VisualGrafico {
  if (a.kind === 'series') return 'linha';
  const categorias = categoriasDoGrafico(a);
  const deitadas =
    categorias.length > MAX_BARRAS_EM_PE || categorias.some((c) => c.length > MAX_ROTULO_EM_PE);
  return deitadas ? 'barras_horizontais' : 'barras';
}

/** Os tipos que cabem nos dados, na ordem de `VISUAIS_GRAFICO`. Sempre inclui o padrão. */
export function visuaisPermitidos(a: ArtefatoGrafico): VisualGrafico[] {
  const base: readonly VisualGrafico[] = a.kind === 'bars' ? VISUAIS_GRAFICO : VISUAIS_SERIES;
  const padrao = visualPadrao(a);
  const lista = itens(a);
  const series = quantasSeries(a);
  const categorias = categoriasDoGrafico(a).length;
  const valores = lista.flatMap((i) => (i.valor === null ? [] : [i.valor]));
  const positivos =
    valores.length > 0 && valores.every((v) => v >= 0) && valores.some((v) => v > 0);
  const cabe = (v: VisualGrafico): boolean => {
    if (v === padrao) return true;
    if (categorias === 0) return false;
    switch (v) {
      case 'barras_empilhadas':
      case 'area_empilhada':
        return series >= 2;
      case 'pizza':
      case 'donut':
        return series === 1 && positivos && somaFazSentido(a.unit, valores);
      case 'radial':
        return series === 1 && positivos && categorias <= MAX_FATIAS;
      case 'radar':
        return categorias >= MIN_RADAR && categorias <= MAX_RADAR;
      default:
        return true;
    }
  };
  return base.filter(cabe);
}

/** O tipo que o canal desenha: o pedido (ou o do artefato) se couber; senão, o padrão. */
export function visualEfetivo(
  a: ArtefatoGrafico,
  pedido: VisualGrafico | null | undefined = a.visual,
): VisualGrafico {
  return pedido && visuaisPermitidos(a).includes(pedido) ? pedido : visualPadrao(a);
}

/**
 * Fatias da pizza/donut: as maiores primeiro; passou de `max`, as menores somam em "Outros"
 * (a tabela alternativa continua com todas). Sem valor (`null`) fica de fora.
 */
export function agruparFatias<T extends { rotulo: string; valor: number | null }>(
  fatias: readonly T[],
  max = MAX_FATIAS,
): { rotulo: string; valor: number; outros?: number }[] {
  const ordenadas = fatias
    .flatMap((f) => (f.valor === null ? [] : [{ rotulo: f.rotulo, valor: f.valor }]))
    .sort((x, y) => y.valor - x.valor);
  if (ordenadas.length <= max) return ordenadas;
  const resto = ordenadas.slice(max - 1);
  return [
    ...ordenadas.slice(0, max - 1),
    {
      rotulo: ROTULO_OUTROS,
      valor: resto.reduce((t, f) => t + f.valor, 0),
      outros: resto.length,
    },
  ];
}
