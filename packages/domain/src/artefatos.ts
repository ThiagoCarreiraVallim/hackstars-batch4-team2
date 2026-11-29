// Artefatos tipados das ferramentas analíticas do agente (MCP, #99). A ferramenta devolve um
// texto curto para o modelo e o artefato no `structuredContent`, que o canal desenha (texto
// ou arquivo no WhatsApp, cartão ou gráfico no chat web) sem o número passar pelo modelo.
//
// Lista fechada de formatos, sem formato padrão. Cada um se reconhece por um campo obrigatório
// próprio (`CAMPO_OBRIGATORIO_ARTEFATO`), como em `artefatos.py` do Fatia. Dinheiro vai em
// centavos inteiros; datas em ISO (AAAA-MM, AAAA-MM-DD ou instante UTC).
import { z } from 'zod';

export const KINDS_ARTEFATO = [
  'metric',
  'bars',
  'series',
  'report',
  'comparison',
  'list',
  'timeline',
  'file',
] as const;
export type KindArtefato = (typeof KINDS_ARTEFATO)[number];

/** Campo que identifica cada formato (o `report` também exige `rows`). */
export const CAMPO_OBRIGATORIO_ARTEFATO: Record<KindArtefato, string> = {
  metric: 'value',
  bars: 'bars',
  series: 'points',
  report: 'columns',
  comparison: 'items',
  list: 'items',
  timeline: 'events',
  file: 'url',
};

export const UNIDADES_ARTEFATO = [
  'centavos',
  'centavos_por_litro',
  'litros',
  'km',
  'km_por_litro',
  'percentual',
  'pontos',
  'quantidade',
  'dias',
] as const;
export type UnidadeArtefato = (typeof UNIDADES_ARTEFATO)[number];

/** Unidades de dinheiro: só inteiros (centavos). */
export const UNIDADES_MOEDA: readonly UnidadeArtefato[] = ['centavos', 'centavos_por_litro'];

export const TONS_ARTEFATO = ['ok', 'alerta', 'critico', 'neutro'] as const;

/**
 * Tipo de gráfico pedido para um `bars` ou `series` (#134). Opcional: sem ele, o canal usa o
 * padrão de hoje. É só um pedido: `visualEfetivo` (regras/visual-grafico.ts) cai no padrão
 * quando o tipo não cabe nos dados. Espelho em `apps/agent/agent/analitico/artefatos.py`.
 */
export const VISUAIS_GRAFICO = [
  'barras',
  'barras_horizontais',
  'barras_empilhadas',
  'linha',
  'area',
  'area_empilhada',
  'pizza',
  'donut',
  'radar',
  'radial',
] as const;
export type VisualGrafico = (typeof VISUAIS_GRAFICO)[number];
export const visualGraficoSchema = z.enum(VISUAIS_GRAFICO);

const unidade = z.enum(UNIDADES_ARTEFATO);
const numero = z.number().finite();
const texto = (max: number) => z.string().min(1).max(max);
const MSG_CENTAVOS = 'Dinheiro vai em centavos inteiros.';

/** Valor coerente com a unidade: moeda só inteira. */
export function valorNaUnidade(valor: unknown, u: UnidadeArtefato | undefined): boolean {
  if (typeof valor !== 'number' || !u || !UNIDADES_MOEDA.includes(u)) return true;
  return Number.isInteger(valor);
}

const base = {
  title: texto(120),
  subtitle: z.string().max(200).optional(),
  /** Período coberto (AAAA-MM ou AAAA-MM-DD, nos dois). */
  period: z.object({ from: z.string(), to: z.string() }).optional(),
  /** true = parte dos números vem de dado simulado (seed ou planilha simulada). */
  simulado: z.boolean().optional(),
  /** Observação curta para o rodapé do cartão (origem dos dados, cobertura). */
  note: z.string().max(300).optional(),
};

const valorRotulado = z.object({
  label: texto(120),
  value: numero.nullable(),
  unit: unidade,
});

export const artefatoMetricSchema = z
  .object({
    kind: z.literal('metric'),
    ...base,
    value: numero.nullable(),
    unit: unidade,
    /** Variação contra o período anterior (ou outra base em `label`). */
    change: z.object({ value: numero, unit: unidade, label: z.string().max(120) }).optional(),
    /** Outros números do mesmo cartão (meta, média, período anterior). */
    compare: z.array(valorRotulado).max(12).optional(),
  })
  .superRefine((a, ctx) => {
    const ok =
      valorNaUnidade(a.value, a.unit) &&
      (!a.change || valorNaUnidade(a.change.value, a.change.unit)) &&
      (a.compare ?? []).every((c) => valorNaUnidade(c.value, c.unit));
    if (!ok) ctx.addIssue({ code: 'custom', message: MSG_CENTAVOS, path: ['value'] });
  });

export const artefatoBarsSchema = z
  .object({
    kind: z.literal('bars'),
    ...base,
    unit: unidade,
    /** Tipo de gráfico pedido (#134); ausente = o padrão do canal. */
    visual: visualGraficoSchema.optional(),
    /** Nomes das séries, na ordem da legenda (barras agrupadas ou empilhadas). */
    series: z.array(texto(60)).max(12).optional(),
    bars: z
      .array(
        z.object({
          label: texto(120),
          value: numero,
          series: z.string().max(60).optional(),
          id: z.string().max(80).optional(),
        }),
      )
      .max(500),
  })
  .superRefine((a, ctx) => {
    if (!a.bars.every((b) => valorNaUnidade(b.value, a.unit))) {
      ctx.addIssue({ code: 'custom', message: MSG_CENTAVOS, path: ['bars'] });
    }
  });

export const artefatoSeriesSchema = z
  .object({
    kind: z.literal('series'),
    ...base,
    unit: unidade,
    /** Tipo de gráfico pedido (#134); ausente = linha. */
    visual: visualGraficoSchema.optional(),
    series: z.array(texto(60)).max(12).optional(),
    points: z
      .array(
        z.object({
          /** AAAA-MM (mês a mês) ou AAAA-MM-DD. */
          x: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/, 'Use AAAA-MM ou AAAA-MM-DD.'),
          value: numero.nullable(),
          series: z.string().max(60).optional(),
        }),
      )
      .max(1000),
  })
  .superRefine((a, ctx) => {
    if (!a.points.every((p) => valorNaUnidade(p.value, a.unit))) {
      ctx.addIssue({ code: 'custom', message: MSG_CENTAVOS, path: ['points'] });
    }
  });

const celula = z.union([z.string(), numero, z.boolean(), z.null()]);

export const artefatoReportSchema = z
  .object({
    kind: z.literal('report'),
    ...base,
    columns: z
      .array(
        z.object({
          key: texto(60),
          label: texto(80),
          unit: unidade.optional(),
        }),
      )
      .min(1)
      .max(30),
    rows: z.array(z.record(z.string(), celula)).max(1000),
    /** Linha de totais (mesmas chaves de `columns`). */
    totals: z.record(z.string(), celula).optional(),
    /** Total de linhas antes do corte em `rows` (quando a lista foi resumida). */
    total: z.number().int().min(0).optional(),
  })
  .superRefine((a, ctx) => {
    const linhas = a.totals ? [...a.rows, a.totals] : a.rows;
    const ok = a.columns.every((c) => linhas.every((l) => valorNaUnidade(l[c.key], c.unit)));
    if (!ok) ctx.addIssue({ code: 'custom', message: MSG_CENTAVOS, path: ['rows'] });
  });

export const artefatoComparisonSchema = z
  .object({
    kind: z.literal('comparison'),
    ...base,
    unit: unidade,
    items: z
      .array(
        z.object({
          label: texto(120),
          value: numero.nullable(),
          detail: z.string().max(200).optional(),
        }),
      )
      .max(20),
  })
  .superRefine((a, ctx) => {
    if (!a.items.every((i) => valorNaUnidade(i.value, a.unit))) {
      ctx.addIssue({ code: 'custom', message: MSG_CENTAVOS, path: ['items'] });
    }
  });

const campoLista = z.object({
  label: texto(60),
  value: z.union([z.string().max(200), numero, z.null()]),
  unit: unidade.optional(),
});

export const artefatoListSchema = z
  .object({
    kind: z.literal('list'),
    ...base,
    items: z
      .array(
        z.object({
          id: z.string().max(80).optional(),
          title: texto(160),
          subtitle: z.string().max(200).optional(),
          status: z.string().max(60).optional(),
          tone: z.enum(TONS_ARTEFATO).optional(),
          fields: z.array(campoLista).max(12).optional(),
        }),
      )
      .max(200),
    /** Total antes do corte em `items`. */
    total: z.number().int().min(0).optional(),
  })
  .superRefine((a, ctx) => {
    const ok = a.items.every((i) => (i.fields ?? []).every((f) => valorNaUnidade(f.value, f.unit)));
    if (!ok) ctx.addIssue({ code: 'custom', message: MSG_CENTAVOS, path: ['items'] });
  });

export const artefatoTimelineSchema = z.object({
  kind: z.literal('timeline'),
  ...base,
  events: z
    .array(
      z.object({
        /** Instante ISO 8601 (UTC). */
        at: z.iso.datetime({ offset: true }),
        type: z.string().max(40),
        text: texto(300),
      }),
    )
    .max(200),
});

export const artefatoFileSchema = z.object({
  kind: z.literal('file'),
  ...base,
  url: z.url(),
  name: texto(160),
  mimetype: texto(120),
  /** Tamanho em bytes. */
  size: z.number().int().min(0).optional(),
  /** Até quando a URL vale (ISO 8601). */
  expires: z.iso.datetime({ offset: true }).optional(),
});

export const artefatoSchema = z.discriminatedUnion('kind', [
  artefatoMetricSchema,
  artefatoBarsSchema,
  artefatoSeriesSchema,
  artefatoReportSchema,
  artefatoComparisonSchema,
  artefatoListSchema,
  artefatoTimelineSchema,
  artefatoFileSchema,
]);
export type Artefato = z.output<typeof artefatoSchema>;
export type ArtefatoDe<K extends KindArtefato> = Extract<Artefato, { kind: K }>;

/** Reais (número com casas) → centavos inteiros. */
export function centavos(reais: number): number {
  return Math.round(reais * 100);
}

/** Como `centavos`, mas `null`, `undefined` e valor não finito viram `null`. */
export function centavosOuNull(reais: number | null | undefined): number | null {
  return reais === null || reais === undefined || !Number.isFinite(reais) ? null : centavos(reais);
}
