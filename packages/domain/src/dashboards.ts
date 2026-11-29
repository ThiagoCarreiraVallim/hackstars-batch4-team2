// Dashboards salvos (#107): cada widget guarda a CONSULTA (ferramenta do /mcp + argumentos), não
// o resultado. A API roda a consulta de novo a cada abertura, com o acesso de quem está vendo:
// um dashboard compartilhado mostra a cada pessoa só o escopo dela (C4, LGPD).
//
// Grade de 12 colunas (react-grid-layout na web); no celular, uma coluna na ordem (y, x).
import { z } from 'zod';
import {
  artefatoSchema,
  visualGraficoSchema,
  type KindArtefato,
  type VisualGrafico,
} from './artefatos';
import { PAPEIS_ASSISTENTE } from './assistente';

/** Formatos que viram widget: todos menos `file` (link de 15 min não se atualiza). */
export const KINDS_WIDGET = [
  'metric',
  'bars',
  'series',
  'report',
  'comparison',
  'list',
  'timeline',
] as const satisfies readonly KindArtefato[];
export type KindWidget = (typeof KINDS_WIDGET)[number];

/** Ferramentas do /mcp que não viram widget: geram arquivo ou só trocam nome por id. */
export const FERRAMENTAS_FORA_DO_DASHBOARD = [
  'gerar_relatorio',
  'gerar_grafico',
  'opcoes_filtro',
] as const;

export function ferramentaViraWidget(nome: string, kind: KindArtefato): boolean {
  return (
    (KINDS_WIDGET as readonly string[]).includes(kind) &&
    !(FERRAMENTAS_FORA_DO_DASHBOARD as readonly string[]).includes(nome)
  );
}

/** Quem tem dashboards: os mesmos níveis do assistente (gestores e diretoria, #127). */
export const PAPEIS_DASHBOARD = PAPEIS_ASSISTENTE;
export type PapelDashboard = (typeof PAPEIS_DASHBOARD)[number];

export function podeUsarDashboards(papeis: readonly string[]): boolean {
  return papeis.some((p) => (PAPEIS_DASHBOARD as readonly string[]).includes(p));
}

export const COLUNAS_DASHBOARD = 12;
/** Altura de uma linha da grade em px (a web usa o mesmo número). */
export const ALTURA_LINHA_DASHBOARD = 40;
export const MAX_ALTURA_WIDGET = 24;
export const MAX_LINHA_DASHBOARD = 500;
export const MAX_WIDGETS_DASHBOARD = 24;
export const MAX_DASHBOARDS = 30;
export const MAX_NOME_DASHBOARD = 60;
export const MAX_TITULO_WIDGET = 80;
/** Argumentos de um widget, em JSON. */
export const MAX_ARGUMENTOS_WIDGET = 2000;
/** Para onde vai o "fixar no painel" sem dashboard escolhido, quando a pessoa ainda não tem um. */
export const NOME_PAINEL_PADRAO = 'Meu painel';

export const nomeDashboardSchema = z
  .string({ error: 'Informe o nome do dashboard.' })
  .trim()
  .min(1, 'Informe o nome do dashboard.')
  .max(MAX_NOME_DASHBOARD, `Use até ${MAX_NOME_DASHBOARD} caracteres.`);

export const tituloWidgetSchema = z
  .string()
  .trim()
  .min(1, 'Informe o título.')
  .max(MAX_TITULO_WIDGET, `Use até ${MAX_TITULO_WIDGET} caracteres.`);

/** Nome de ferramenta do /mcp (snake_case). */
export const nomeFerramentaSchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]{1,63}$/, 'Ferramenta inválida.');

const inteiro = (min: number, max: number) => z.number().int().min(min).max(max);

export const posicaoWidgetSchema = z
  .object({
    x: inteiro(0, COLUNAS_DASHBOARD - 1),
    y: inteiro(0, MAX_LINHA_DASHBOARD),
    w: inteiro(1, COLUNAS_DASHBOARD),
    h: inteiro(1, MAX_ALTURA_WIDGET),
  })
  .refine((p) => p.x + p.w <= COLUNAS_DASHBOARD, {
    message: `O widget passa da coluna ${COLUNAS_DASHBOARD}.`,
    path: ['w'],
  });
export type PosicaoWidget = z.output<typeof posicaoWidgetSchema>;

export const argumentosWidgetSchema = z
  .record(z.string(), z.unknown())
  .refine((a) => JSON.stringify(a).length <= MAX_ARGUMENTOS_WIDGET, {
    message: `Argumentos demais (até ${MAX_ARGUMENTOS_WIDGET} caracteres).`,
  });

/** Formatos em que o widget guarda o tipo de gráfico (#134). */
export const KINDS_COM_VISUAL = ['bars', 'series'] as const satisfies readonly KindWidget[];

export function kindTemVisual(kind: string): kind is (typeof KINDS_COM_VISUAL)[number] {
  return (KINDS_COM_VISUAL as readonly string[]).includes(kind);
}

/** Tipo de gráfico salvo no widget; `null` (no update) = volta ao padrão. */
export const visualWidgetSchema = visualGraficoSchema.nullable();

/** Um widget novo: a consulta e, se quiser, o título, o tipo de gráfico e a posição. */
export const widgetNovoSchema = z.object({
  ferramenta: nomeFerramentaSchema,
  argumentos: argumentosWidgetSchema.default({}),
  titulo: tituloWidgetSchema.optional(),
  visual: visualGraficoSchema.optional(),
  posicao: posicaoWidgetSchema.optional(),
});
export type WidgetNovo = z.output<typeof widgetNovoSchema>;

/** Mudança num widget: título, posição ou tipo de gráfico (pelo menos um). */
export const widgetAtualizacaoSchema = z
  .object({
    titulo: tituloWidgetSchema.optional(),
    posicao: posicaoWidgetSchema.optional(),
    visual: visualWidgetSchema.optional(),
  })
  .refine((d) => d.titulo !== undefined || d.posicao !== undefined || d.visual !== undefined, {
    message: 'Informe o título, a posição ou o tipo de gráfico.',
  });
export type WidgetAtualizacao = z.output<typeof widgetAtualizacaoSchema>;

/**
 * O artefato de agora com o tipo salvo no widget. Só `bars` e `series` têm tipo; nos outros, e
 * sem tipo salvo, o artefato segue como a ferramenta devolveu.
 */
export function aplicarVisualAoArtefato<A extends { kind: KindArtefato }>(
  artefato: A,
  visual: VisualGrafico | null | undefined,
): A {
  return visual && kindTemVisual(artefato.kind) ? { ...artefato, visual } : artefato;
}

/** Papéis que também veem o dashboard (só leitura, cada um com o próprio escopo). */
export const compartilhadoComSchema = z
  .array(z.enum(PAPEIS_DASHBOARD))
  .max(PAPEIS_DASHBOARD.length)
  .transform((l) => [...new Set(l)]);

/** Configuração da grade (`dashboards.layout`). As posições ficam em cada widget. */
export const layoutDashboardSchema = z.object({
  versao: z.literal(1),
  colunas: z.literal(COLUNAS_DASHBOARD),
  alturaLinha: z.literal(ALTURA_LINHA_DASHBOARD),
});
export type LayoutDashboard = z.output<typeof layoutDashboardSchema>;
export const LAYOUT_PADRAO: LayoutDashboard = {
  versao: 1,
  colunas: COLUNAS_DASHBOARD,
  alturaLinha: ALTURA_LINHA_DASHBOARD,
};

/** Tamanho inicial por formato (colunas × linhas de 40 px): o cartão do assistente cabe sem rolar. */
export const TAMANHO_PADRAO_WIDGET: Record<KindWidget, { w: number; h: number }> = {
  metric: { w: 4, h: 8 },
  comparison: { w: 6, h: 8 },
  bars: { w: 6, h: 10 },
  series: { w: 6, h: 10 },
  report: { w: 12, h: 9 },
  list: { w: 6, h: 10 },
  timeline: { w: 6, h: 10 },
};

const sobrepoe = (a: PosicaoWidget, b: PosicaoWidget) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Primeira vaga livre (de cima para baixo, da esquerda para a direita) para um widget w×h. */
export function proximaPosicao(
  ocupadas: readonly PosicaoWidget[],
  tamanho: { w: number; h: number },
): PosicaoWidget {
  const w = Math.min(Math.max(1, tamanho.w), COLUNAS_DASHBOARD);
  const h = Math.min(Math.max(1, tamanho.h), MAX_ALTURA_WIDGET);
  const fundo = ocupadas.reduce((m, p) => Math.max(m, p.y + p.h), 0);
  for (let y = 0; y <= fundo; y++) {
    for (let x = 0; x + w <= COLUNAS_DASHBOARD; x++) {
      const candidata = { x, y, w, h };
      if (!ocupadas.some((p) => sobrepoe(p, candidata))) return candidata;
    }
  }
  return { x: 0, y: Math.min(fundo, MAX_LINHA_DASHBOARD), w, h };
}

/** Ordem no celular (uma coluna): de cima para baixo, depois da esquerda para a direita. */
export function ordemNoCelular<T extends { posicao: PosicaoWidget }>(widgets: readonly T[]): T[] {
  return [...widgets].sort((a, b) => a.posicao.y - b.posicao.y || a.posicao.x - b.posicao.x);
}

const RE_MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const mes = z.string().regex(RE_MES, 'Use o formato AAAA-MM.');

/**
 * Filtros de quem vê (topo da gestão + período da tela), em camelCase. Valem para todo widget
 * cuja ferramenta aceita o argumento; o resto do widget fica como foi salvo.
 */
export const filtrosDashboardSchema = z
  .object({
    empresaId: z.uuid().optional(),
    filialId: z.uuid().optional(),
    departamentoId: z.uuid().optional(),
    de: mes.optional(),
    ate: mes.optional(),
  })
  .refine((f) => !f.de || !f.ate || f.de <= f.ate, {
    message: 'O início precisa vir antes do fim.',
    path: ['de'],
  });
export type FiltrosDashboard = z.output<typeof filtrosDashboardSchema>;

/**
 * Argumentos do widget com os filtros de quem vê. `aceitas` = chaves (camelCase) da entrada da
 * ferramenta. Área: troca empresa, unidade e setor. Período: `de`/`ate` quando a ferramenta tem
 * os dois; `mes` recebe o `ate` (ou o `de`). Nada além disso muda.
 */
export function aplicarFiltrosAoWidget(
  aceitas: readonly string[],
  argumentos: Readonly<Record<string, unknown>>,
  filtros: FiltrosDashboard,
): Record<string, unknown> {
  const tem = (k: string) => aceitas.includes(k);
  const saida: Record<string, unknown> = { ...argumentos };
  for (const k of ['empresaId', 'filialId', 'departamentoId'] as const) {
    if (filtros[k] && tem(k)) saida[k] = filtros[k];
  }
  if ((filtros.de || filtros.ate) && tem('de') && tem('ate')) {
    saida.de = filtros.de ?? filtros.ate;
    saida.ate = filtros.ate ?? filtros.de;
  } else if ((filtros.ate || filtros.de) && tem('mes')) {
    saida.mes = filtros.ate ?? filtros.de;
  }
  return saida;
}

/** Erro de um widget em `GET /dashboards/:id/dados` (categoria do /mcp, `erros.ts`). */
export const erroWidgetSchema = z.object({ categoria: z.string(), mensagem: z.string() });

/** Resultado de um widget: o artefato de agora, ou o erro (sem permissão, fora da área...). */
export const dadosWidgetSchema = z.discriminatedUnion('ok', [
  z.object({ id: z.string(), ok: z.literal(true), artefato: artefatoSchema }),
  z.object({ id: z.string(), ok: z.literal(false), erro: erroWidgetSchema }),
]);
export type DadosWidget = z.output<typeof dadosWidgetSchema>;

/** Corpo de `GET /dashboards/:id/dados` (fora do SnakeCaseInterceptor: o artefato vai inteiro). */
export const dadosDashboardSchema = z.object({
  dashboard_id: z.string(),
  gerado_em: z.iso.datetime({ offset: true }),
  widgets: z.array(dadosWidgetSchema),
});
export type DadosDashboard = z.output<typeof dadosDashboardSchema>;
