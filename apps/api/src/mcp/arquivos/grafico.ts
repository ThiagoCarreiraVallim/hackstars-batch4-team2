// Gráfico PNG 1080×1080 (#102) a partir de um artefato `bars` ou `series`, sem navegador:
// monta um SVG à mão e rasteriza com o resvg (Rust, binário pronto para glibc e musl), com a
// Inter da marca. Barras horizontais (empilhadas quando há séries) e linhas para `series`.
import { createRequire } from 'node:module';
import type { ArtefatoDe } from '@frota/domain';
import type * as ResvgJs from '@resvg/resvg-js';
import { COR, MARCA, corDaSerie, fontes } from './marca';
import { formatarValor, instanteBr, periodoTexto, rotuloData } from './tabela';

export const LADO = 1080;
const MARGEM = 64;
const TOPO_GRAFICO = 330;
const BASE_GRAFICO = 960;
const MAX_BARRAS = 10;

export type ArtefatoGrafico = ArtefatoDe<'bars'> | ArtefatoDe<'series'>;

export interface MetaGrafico {
  recorte: string;
  geradoEm: Date;
  fonte: string;
}

export const escaparXml = (t: string) =>
  t
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/** Corta o texto para caber (estimativa: 0,56 × tamanho da fonte por caractere). */
export function caber(t: string, largura: number, tamanho: number): string {
  const max = Math.max(3, Math.floor(largura / (tamanho * 0.56)));
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

function txt(
  t: string,
  x: number,
  y: number,
  o: { tamanho: number; cor?: string; negrito?: boolean; ancora?: 'start' | 'end' | 'middle' },
) {
  return (
    `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="Inter" font-size="${o.tamanho}"` +
    ` font-weight="${o.negrito ? 700 : 400}" fill="${o.cor ?? COR.tinta}"` +
    ` text-anchor="${o.ancora ?? 'start'}">${escaparXml(t)}</text>`
  );
}

interface Grupo {
  rotulo: string;
  partes: { serie?: string; valor: number }[];
  total: number;
}

/** Barras agrupadas por rótulo (as séries empilham); além de 10, o resto vira "Outros". */
export function gruposDasBarras(a: ArtefatoDe<'bars'>): Grupo[] {
  const mapa = new Map<string, Grupo>();
  for (const b of a.bars) {
    const g = mapa.get(b.label) ?? { rotulo: b.label, partes: [], total: 0 };
    const parte = g.partes.find((p) => p.serie === b.series);
    if (parte) parte.valor += b.value;
    else g.partes.push({ serie: b.series, valor: b.value });
    g.total += b.value;
    mapa.set(b.label, g);
  }
  const grupos = [...mapa.values()];
  const cronologico = grupos.every((g) => /^\d{4}-\d{2}(-\d{2})?$/.test(g.rotulo));
  grupos.sort((x, y) => (cronologico ? x.rotulo.localeCompare(y.rotulo) : y.total - x.total));
  if (cronologico || grupos.length <= MAX_BARRAS) return grupos.slice(-MAX_BARRAS * 2);
  const resto = grupos.slice(MAX_BARRAS - 1);
  const outros: Grupo = { rotulo: `Outros (${resto.length})`, partes: [], total: 0 };
  for (const g of resto) {
    for (const p of g.partes) {
      const atual = outros.partes.find((o) => o.serie === p.serie);
      if (atual) atual.valor += p.valor;
      else outros.partes.push({ ...p });
    }
    outros.total += g.total;
  }
  return [...grupos.slice(0, MAX_BARRAS - 1), outros];
}

function seriesDe(a: ArtefatoGrafico): string[] {
  const usadas =
    a.kind === 'bars' ? a.bars.map((b) => b.series ?? '') : a.points.map((p) => p.series ?? '');
  return [...new Set([...(a.series ?? []), ...usadas.filter(Boolean)])].filter((s) =>
    usadas.includes(s),
  );
}

function legenda(series: string[], y: number): string {
  let x = MARGEM;
  return series
    .map((s, i) => {
      const parte =
        `<rect x="${x}" y="${y - 18}" width="22" height="22" rx="5" fill="${corDaSerie(s, i)}"/>` +
        txt(s, x + 32, y, { tamanho: 24, cor: COR.suave });
      x += 32 + Math.ceil(s.length * 24 * 0.56) + 36;
      return parte;
    })
    .join('');
}

function barras(a: ArtefatoDe<'bars'>, series: string[]): string {
  const grupos = gruposDasBarras(a);
  if (!grupos.length) return semDados();
  const xBarra = 380;
  const larguraMax = LADO - MARGEM - xBarra - 190;
  const maior = Math.max(...grupos.map((g) => g.total), 0) || 1;
  const altura = Math.min(80, (BASE_GRAFICO - TOPO_GRAFICO) / grupos.length);
  const espessura = Math.max(14, altura * 0.62);
  const tamanho = Math.min(26, Math.max(16, altura * 0.36));
  return grupos
    .map((g, n) => {
      const y = TOPO_GRAFICO + n * altura;
      const meio = y + altura / 2;
      let x = xBarra;
      const segmentos = g.partes
        .filter((p) => p.valor > 0)
        .map((p) => {
          const w = (p.valor / maior) * larguraMax;
          const i = Math.max(0, series.indexOf(p.serie ?? ''));
          const r = `<rect class="barra" x="${x.toFixed(1)}" y="${(meio - espessura / 2).toFixed(1)}" width="${Math.max(2, w).toFixed(1)}" height="${espessura.toFixed(1)}" fill="${p.serie ? corDaSerie(p.serie, i) : COR.primaria}"/>`;
          x += w;
          return r;
        })
        .join('');
      return (
        txt(
          caber(rotuloData(g.rotulo), xBarra - MARGEM - 16, tamanho),
          xBarra - 16,
          meio + tamanho * 0.35,
          {
            tamanho,
            ancora: 'end',
          },
        ) +
        segmentos +
        txt(formatarValor(g.total, a.unit), Math.max(x, xBarra) + 12, meio + tamanho * 0.35, {
          tamanho,
          negrito: true,
        })
      );
    })
    .join('');
}

function linhas(a: ArtefatoDe<'series'>, series: string[]): string {
  const pontos = a.points.filter((p) => p.value !== null) as {
    x: string;
    value: number;
    series?: string;
  }[];
  if (!pontos.length) return semDados();
  const xs = [...new Set(a.points.map((p) => p.x))].sort();
  const maior = Math.max(...pontos.map((p) => p.value), 0) || 1;
  const esquerda = MARGEM + 150;
  const direita = LADO - MARGEM - 20;
  const topo = TOPO_GRAFICO + 20;
  const base = BASE_GRAFICO - 50;
  const px = (x: string) =>
    xs.length === 1
      ? (esquerda + direita) / 2
      : esquerda + (xs.indexOf(x) / (xs.length - 1)) * (direita - esquerda);
  const py = (v: number) => base - (v / maior) * (base - topo);
  const grade = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => {
      const y = base - f * (base - topo);
      return (
        `<line x1="${esquerda}" y1="${y.toFixed(1)}" x2="${direita}" y2="${y.toFixed(1)}" stroke="${COR.borda}" stroke-width="2"/>` +
        txt(formatarValor(Math.round(maior * f), a.unit), esquerda - 14, y + 8, {
          tamanho: 20,
          cor: COR.suave,
          ancora: 'end',
        })
      );
    })
    .join('');
  const passo = Math.ceil(xs.length / 8);
  const eixo = xs
    .map((x, i) =>
      i % passo === 0 || i === xs.length - 1
        ? txt(rotuloData(x), px(x), base + 40, { tamanho: 20, cor: COR.suave, ancora: 'middle' })
        : '',
    )
    .join('');
  const nomes = series.length ? series : [''];
  const tracos = nomes
    .map((s, i) => {
      const da = pontos
        .filter((p) => !series.length || (p.series ?? '') === s)
        .sort((p, q) => p.x.localeCompare(q.x));
      const cor = s ? corDaSerie(s, i) : COR.primaria;
      const caminho = da.map((p) => `${px(p.x).toFixed(1)},${py(p.value).toFixed(1)}`).join(' ');
      const ultimo = da.at(-1);
      return (
        `<polyline class="linha" points="${caminho}" fill="none" stroke="${cor}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>` +
        da
          .map(
            (p) =>
              `<circle cx="${px(p.x).toFixed(1)}" cy="${py(p.value).toFixed(1)}" r="8" fill="${cor}"/>`,
          )
          .join('') +
        (ultimo
          ? txt(
              formatarValor(ultimo.value, a.unit),
              Math.min(px(ultimo.x), direita - 10),
              py(ultimo.value) - 20,
              {
                tamanho: 22,
                negrito: true,
                ancora: 'end',
              },
            )
          : '')
      );
    })
    .join('');
  return grade + eixo + tracos;
}

const semDados = () =>
  txt('Sem dados neste período e recorte.', LADO / 2, (TOPO_GRAFICO + BASE_GRAFICO) / 2, {
    tamanho: 30,
    cor: COR.suave,
    ancora: 'middle',
  });

/**
 * SVG do gráfico: marca, título, período e recorte em cima; fonte e data embaixo. O tipo pedido
 * no artefato (`visual`, #134: pizza, radar...) não muda o PNG: `bars` sai em barras e `series`
 * em linhas, que leem bem no WhatsApp.
 */
export function svgGrafico(a: ArtefatoGrafico, meta: MetaGrafico): string {
  const largura = LADO - 2 * MARGEM;
  const periodo = periodoTexto(a.period);
  const linhaContexto = [periodo, meta.recorte].filter(Boolean).join(' · ');
  const series = seriesDe(a);
  const corpo = a.kind === 'bars' ? barras(a, series) : linhas(a, series);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${LADO}" height="${LADO}" viewBox="0 0 ${LADO} ${LADO}">`,
    `<defs><linearGradient id="faixa" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${COR.primaria}"/><stop offset="1" stop-color="${COR.ciano}"/></linearGradient></defs>`,
    `<rect width="${LADO}" height="${LADO}" fill="${COR.branco}"/>`,
    `<rect width="${LADO}" height="12" fill="url(#faixa)"/>`,
    txt(MARCA, MARGEM, 84, { tamanho: 28, negrito: true, cor: COR.primaria }),
    txt(caber(a.title, largura, 46), MARGEM, 158, { tamanho: 46, negrito: true }),
    txt(caber(linhaContexto, largura, 26), MARGEM, 206, { tamanho: 26, cor: COR.suave }),
    a.subtitle
      ? txt(caber(a.subtitle, largura, 28), MARGEM, 252, { tamanho: 28, negrito: true })
      : '',
    series.length > 1 ? legenda(series, 300) : '',
    corpo,
    a.simulado
      ? txt('Atenção: parte dos números vem de dados simulados.', MARGEM, 1000, {
          tamanho: 20,
          cor: COR.atencao,
        })
      : '',
    txt(
      caber(`Fonte: ${meta.fonte} · gerado em ${instanteBr(meta.geradoEm)} (Cuiabá)`, largura, 20),
      MARGEM,
      1036,
      { tamanho: 20, cor: COR.suave },
    ),
    '</svg>',
  ].join('');
}

const requerer = createRequire(import.meta.url);

/** Rasteriza o SVG (resvg carregado só na primeira geração). */
export function pngDoSvg(svg: string): Buffer {
  const { Resvg } = requerer('@resvg/resvg-js') as typeof ResvgJs;
  const f = fontes();
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: LADO },
    font: { fontFiles: [f.regular, f.negrito], loadSystemFonts: false, defaultFontFamily: 'Inter' },
  });
  return Buffer.from(resvg.render().asPng());
}

export function gerarPng(a: ArtefatoGrafico, meta: MetaGrafico): Buffer {
  return pngDoSvg(svgGrafico(a, meta));
}
