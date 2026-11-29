// Agregações puras sobre as linhas do C3 (a API manda tudo agrupado por todas as dimensões e a
// tela recorta): séries mensais, rankings e a tabela pivô (como `pivotTable` do protótipo).
import type { LinhaGrafico } from '@frota/ui';
import { rotuloMes } from './periodo';

/** Soma `valor` por chave (chave nula fica de fora). */
export function somarPor<T>(
  linhas: readonly T[],
  chave: (l: T) => string | null | undefined,
  valor: (l: T) => number,
): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of linhas) {
    const k = chave(l);
    if (k === null || k === undefined) continue;
    m.set(k, (m.get(k) ?? 0) + valor(l));
  }
  return m;
}

export function somar<T>(linhas: readonly T[], valor: (l: T) => number): number {
  return linhas.reduce((t, l) => t + valor(l), 0);
}

/**
 * Uma linha por mês do período (`mes` = "jan/26"), uma coluna por série. Mês sem dado = 0.
 */
export function serieMensal<T extends { mes: string | null }>(
  linhas: readonly T[],
  meses: readonly string[],
  serie: (l: T) => string | null | undefined,
  valor: (l: T) => number,
  series: readonly string[],
): LinhaGrafico[] {
  const base = new Map(
    meses.map((m) => [m, Object.fromEntries(series.map((s) => [s, 0])) as Record<string, number>]),
  );
  for (const l of linhas) {
    const s = serie(l);
    const linha = l.mes ? base.get(l.mes) : undefined;
    if (!linha || !s || !(s in linha)) continue;
    linha[s] = (linha[s] ?? 0) + valor(l);
  }
  return meses.map((m) => ({ mes: rotuloMes(m), ...arredondar(base.get(m)!) }));
}

function arredondar(o: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 100) / 100]));
}

export interface ItemRanking {
  /** Chave (id da empresa/filial, código da regra…) para o drill. */
  chave: string;
  rotulo: string;
  valor: number;
}

/** Top `n` por valor, do maior para o menor. */
export function ranking<T>(
  linhas: readonly T[],
  item: (l: T) => { chave: string; rotulo: string } | null,
  valor: (l: T) => number,
  n = 10,
): ItemRanking[] {
  const m = new Map<string, ItemRanking>();
  for (const l of linhas) {
    const i = item(l);
    if (!i) continue;
    const atual = m.get(i.chave) ?? { ...i, valor: 0 };
    atual.valor += valor(l);
    m.set(i.chave, atual);
  }
  return [...m.values()]
    .map((i) => ({ ...i, valor: Math.round(i.valor * 100) / 100 }))
    .sort((a, b) => b.valor - a.valor)
    .slice(0, n);
}

export interface Pivo {
  colunas: { chave: string; rotulo: string }[];
  /** Total de colunas antes do corte em `maxColunas`. */
  totalColunas: number;
  linhas: { chave: string; rotulo: string; valores: Record<string, number>; total: number }[];
  totalPorColuna: Record<string, number>;
  total: number;
}

/**
 * Tabela pivô: `top` linhas (maior total primeiro) × até `maxColunas` colunas, com linha e
 * coluna de total. `ordemColunas` fixa a ordem (ex.: meses); sem ela, maior total primeiro.
 */
export function pivotar<T>(
  linhas: readonly T[],
  linhaDim: (l: T) => { chave: string; rotulo: string } | null,
  colunaDim: (l: T) => { chave: string; rotulo: string } | null,
  valor: (l: T) => number,
  opcoes: { top?: number; maxColunas?: number; ordemColunas?: string[] } = {},
): Pivo {
  const { top = 25, maxColunas = 12, ordemColunas } = opcoes;
  const rotulosColuna = new Map<string, string>();
  const porLinha = new Map<string, { rotulo: string; valores: Record<string, number> }>();
  const totalColuna = new Map<string, number>();
  for (const l of linhas) {
    const li = linhaDim(l);
    const co = colunaDim(l);
    if (!li || !co) continue;
    rotulosColuna.set(co.chave, co.rotulo);
    const atual = porLinha.get(li.chave) ?? { rotulo: li.rotulo, valores: {} };
    atual.valores[co.chave] = (atual.valores[co.chave] ?? 0) + valor(l);
    porLinha.set(li.chave, atual);
    totalColuna.set(co.chave, (totalColuna.get(co.chave) ?? 0) + valor(l));
  }
  if (ordemColunas)
    for (const c of ordemColunas) if (!rotulosColuna.has(c)) rotulosColuna.set(c, c);
  const todas = ordemColunas
    ? ordemColunas.filter((c) => rotulosColuna.has(c))
    : [...totalColuna.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  const colunas = todas
    .slice(0, maxColunas)
    .map((c) => ({ chave: c, rotulo: rotulosColuna.get(c)! }));
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const ordenadas = [...porLinha.entries()]
    .map(([chave, l]) => ({
      chave,
      rotulo: l.rotulo,
      valores: Object.fromEntries(colunas.map((c) => [c.chave, r2(l.valores[c.chave] ?? 0)])),
      total: r2(Object.values(l.valores).reduce((a, b) => a + b, 0)),
    }))
    .sort((a, b) => b.total - a.total);
  const visiveis = ordenadas.slice(0, top);
  return {
    colunas,
    totalColunas: todas.length,
    linhas: visiveis,
    totalPorColuna: Object.fromEntries(
      colunas.map((c) => [
        c.chave,
        r2(visiveis.reduce((t, l) => t + (l.valores[c.chave] ?? 0), 0)),
      ]),
    ),
    total: r2(visiveis.reduce((t, l) => t + l.total, 0)),
  };
}
