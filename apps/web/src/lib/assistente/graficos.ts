// Artefatos `bars` e `series` → linhas, séries e config dos gráficos de @frota/ui (e as fatias
// da pizza, donut e radial em `dadosDasFatias`, #134), mais a tabela
// alternativa (texto já formatado). Séries viram chaves `s0`, `s1`… (o nome vai no `config`).
import {
  MAX_FATIAS,
  ROTULO_OUTROS,
  agruparFatias,
  type ArtefatoDe,
  type UnidadeArtefato,
} from '@frota/domain';
import type { ChartConfig, FormatoValor, LinhaGrafico } from '@frota/ui';
import { formatarUnidade, paraGrafico, rotuloData, rotuloMesCurto } from './formato';

/** Até aqui o gráfico mostra; o resto fica na tabela (na série, os pontos mais recentes). */
export const MAX_CATEGORIAS = 20;
export const MAX_PONTOS = 60;
const CORES = 6;

export interface DadosGrafico {
  linhas: LinhaGrafico[];
  series: string[];
  config: ChartConfig;
  formato: FormatoValor;
  /** Categorias que ficaram fora do gráfico (estão na tabela). */
  cortadas: number;
  tabela: { colunas: string[]; linhas: string[][] };
}

function config(nomes: string[]): { series: string[]; config: ChartConfig } {
  const series = nomes.map((_, i) => `s${i}`);
  return {
    series,
    config: Object.fromEntries(
      nomes.map((n, i) => [series[i]!, { label: n, color: `var(--chart-${(i % CORES) + 1})` }]),
    ),
  };
}

function montar(
  itens: { categoria: string; rotulo: string; valor: number | null; serie?: string }[],
  nomesSeries: string[] | undefined,
  titulo: string,
  unidade: UnidadeArtefato,
  cabecalho: string,
  max: { quantos: number; recentes: boolean },
): DadosGrafico {
  const nomes =
    nomesSeries?.length || itens.some((i) => i.serie)
      ? [...new Set([...(nomesSeries ?? []), ...itens.map((i) => i.serie ?? titulo)])]
      : [titulo];
  const { series, config: cfg } = config(nomes);
  const chave = (serie?: string) => series[nomes.indexOf(serie ?? titulo)] ?? series[0]!;
  const porCategoria = new Map<
    string,
    { rotulo: string; valores: Record<string, number | null> }
  >();
  for (const i of itens) {
    const linha = porCategoria.get(i.categoria) ?? { rotulo: i.rotulo, valores: {} };
    linha.valores[chave(i.serie)] = i.valor;
    porCategoria.set(i.categoria, linha);
  }
  const todas = [...porCategoria.values()];
  const formato = paraGrafico(0, unidade).formato;
  return {
    linhas: (max.recentes ? todas.slice(-max.quantos) : todas.slice(0, max.quantos)).map((l) => ({
      categoria: l.rotulo,
      ...Object.fromEntries(
        Object.entries(l.valores).map(([k, v]) => [k, paraGrafico(v, unidade).valor]),
      ),
    })),
    series,
    config: cfg,
    formato,
    cortadas: Math.max(0, todas.length - max.quantos),
    tabela: {
      colunas: [cabecalho, ...nomes],
      linhas: todas.map((l) => [
        l.rotulo,
        ...series.map((s) => formatarUnidade(l.valores[s] ?? null, unidade)),
      ]),
    },
  };
}

export function dadosDasBarras(a: ArtefatoDe<'bars'>): DadosGrafico {
  return montar(
    a.bars.map((b) => ({ categoria: b.label, rotulo: b.label, valor: b.value, serie: b.series })),
    a.series,
    a.title,
    a.unit,
    'Categoria',
    { quantos: MAX_CATEGORIAS, recentes: false },
  );
}

export function dadosDaSerie(a: ArtefatoDe<'series'>): DadosGrafico {
  const ordenados = [...a.points].sort((p, q) => p.x.localeCompare(q.x));
  const dados = montar(
    ordenados.map((p) => ({
      categoria: p.x,
      rotulo: rotuloMesCurto(p.x),
      valor: p.value,
      serie: p.series,
    })),
    a.series,
    a.title,
    a.unit,
    'Período',
    { quantos: MAX_PONTOS, recentes: true },
  );
  // na tabela, o período por extenso ("out/2026")
  const extenso = [...new Set(ordenados.map((p) => p.x))].map(rotuloData);
  return {
    ...dados,
    tabela: {
      ...dados.tabela,
      linhas: dados.tabela.linhas.map((l, i) => [extenso[i] ?? l[0]!, ...l.slice(1)]),
    },
  };
}

/** Barras deitadas quando há muitas categorias ou rótulos longos (nomes de unidade). */
export function barrasDeitadas(linhas: LinhaGrafico[]): boolean {
  return linhas.length > 6 || linhas.some((l) => String(l.categoria ?? '').length > 12);
}

/** Pizza, donut e radial: uma linha por fatia (`nome` = chave no config, `valor`). */
export interface DadosFatias {
  dados: LinhaGrafico[];
  config: ChartConfig;
  formato: FormatoValor;
  /** Valor do anel cheio no radial (percentual: 100%); ausente = o maior valor. */
  maximo?: number;
  /** Quantas categorias foram somadas em "Outros" (a tabela tem todas). */
  outros: number;
}

/** 8 fatias com 6 cores: da 7ª em diante, a cor clareada no fundo do cartão (tema escuro também). */
function corDaFatia(i: number): string {
  const base = `var(--chart-${(i % CORES) + 1})`;
  return i < CORES ? base : `color-mix(in oklab, ${base} 55%, var(--card))`;
}

/**
 * Fatias de um `bars` de uma série (as regras de `visuaisPermitidos` garantem): soma por
 * rótulo em centavos/unidade original, as maiores primeiro e o resto em "Outros".
 */
export function dadosDasFatias(a: ArtefatoDe<'bars'>, max = MAX_FATIAS): DadosFatias {
  const somas = new Map<string, number>();
  for (const b of a.bars) somas.set(b.label, (somas.get(b.label) ?? 0) + b.value);
  const fatias = agruparFatias(
    [...somas].map(([rotulo, valor]) => ({ rotulo, valor })),
    max,
  );
  const chaves = fatias.map((_, i) => `f${i}`);
  const formato = paraGrafico(0, a.unit).formato;
  return {
    dados: fatias.map((f, i) => ({ nome: chaves[i]!, valor: paraGrafico(f.valor, a.unit).valor })),
    config: Object.fromEntries(
      fatias.map((f, i) => [
        chaves[i]!,
        {
          label: f.outros ? `${ROTULO_OUTROS} (${f.outros})` : f.rotulo,
          color: f.outros ? 'var(--muted-foreground)' : corDaFatia(i),
        },
      ]),
    ),
    formato,
    ...(a.unit === 'percentual' ? { maximo: 1 } : {}),
    outros: fatias.find((f) => f.outros)?.outros ?? 0,
  };
}
