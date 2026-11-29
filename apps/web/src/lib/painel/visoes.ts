// Visões de cada widget do painel (como `WVIEWS` do protótipo), já com os dados do gráfico.
// Puro: recebe o que veio do C3 e devolve props serializáveis para os wrappers de @frota/ui.
import type { ChartConfig, FormatoValor, LinhaGrafico } from '@frota/ui';
import type { LinhaBloqueio, LinhaGasto } from '../indicadores/api';
import { ranking, serieMensal, somar, somarPor, type ItemRanking } from './agregar';
import type { DadosPainel } from './dados';
import {
  ROTULO_LOCAL,
  buscaDosFiltros,
  hrefCom,
  rotuloFilial,
  type Busca,
  type DimensaoLocal,
} from './filtros';
import {
  formatarCompacto,
  formatarDecimal,
  formatarInteiro,
  variacao,
  type Variacao,
} from './formato';
import { rotuloMes } from './periodo';

export const INDICADORES = ['total', 'combustivel', 'manutencao', 'locacao'] as const;
export type Indicador = (typeof INDICADORES)[number];
export type WidgetId = Indicador | 'bloqueios';
export type Categoria = Exclude<Indicador, 'total'>;

export const ROTULO_INDICADOR: Record<WidgetId, string> = {
  total: 'Gasto total',
  combustivel: 'Combustível',
  manutencao: 'Manutenção',
  locacao: 'Locação',
  bloqueios: 'Bloqueios',
};

export function ehIndicador(v: string): v is Indicador {
  return (INDICADORES as readonly string[]).includes(v);
}

export const CONFIG_CATEGORIAS = {
  combustivel: { label: 'Combustível', color: 'var(--chart-1)' },
  manutencao: { label: 'Manutenção', color: 'var(--chart-2)' },
  locacao: { label: 'Locação', color: 'var(--chart-3)' },
} satisfies ChartConfig;
const CONFIG_COMBUSTIVEIS = {
  gasolina: { label: 'Gasolina', color: 'var(--chart-5)' },
  etanol: { label: 'Etanol', color: 'var(--chart-4)' },
  diesel: { label: 'Diesel', color: 'var(--chart-6)' },
  flex: { label: 'Flex', color: 'var(--chart-1)' },
} satisfies ChartConfig;
const CONFIG_FROTAS = {
  propria: { label: 'Própria', color: 'var(--chart-1)' },
  locada: { label: 'Locada', color: 'var(--chart-3)' },
} satisfies ChartConfig;
const CORES = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--chart-6)',
];
const CATEGORIAS: Categoria[] = ['combustivel', 'manutencao', 'locacao'];

export interface CardMini {
  rotulo: string;
  valor: string;
  detalhe?: string;
  variacao?: Variacao;
  href?: string;
}

export type Grafico =
  | {
      tipo: 'barras';
      dados: LinhaGrafico[];
      config: ChartConfig;
      series: string[];
      empilhado?: boolean;
      formato: FormatoValor;
      mesParcial?: string;
    }
  | {
      tipo: 'horizontais';
      dados: LinhaGrafico[];
      config: ChartConfig;
      series: string[];
      formato: FormatoValor;
    }
  | {
      tipo: 'linha' | 'area';
      dados: LinhaGrafico[];
      config: ChartConfig;
      series: string[];
      formato: FormatoValor;
    }
  | {
      tipo: 'donut';
      dados: LinhaGrafico[];
      config: ChartConfig;
      chaveNome: string;
      chaveValor: string;
      formato: FormatoValor;
      rotuloTotal: string;
    }
  | { tipo: 'cards'; cards: CardMini[] };

export interface Visao {
  valor: string;
  rotulo: string;
  grafico: Grafico;
  /** Links de drill (mês → detalhe do mês; local → detalhe filtrado). */
  drill?: { rotulo: string; href: string }[];
  vazio: boolean;
}

export interface ContextoPainel {
  dados: DadosPainel;
  local: DimensaoLocal;
  /** searchParams atuais (os filtros são levados no drill e no detalhar). */
  busca: Busca;
}

export function hrefDetalhe(widget: WidgetId, busca: Busca, mais: Record<string, string> = {}) {
  const caminho = widget === 'bloqueios' ? '/bloqueios' : `/gastos/${widget}`;
  return hrefCom(caminho, buscaDosFiltros(busca), mais);
}

const valorGasto = (l: LinhaGasto) => l.valor;
const qtd = (l: LinhaBloqueio) => l.quantidade;

/** Linhas do C3 de uma categoria (ou todas, no total). */
export function linhasDe(dados: DadosPainel, indicador: Indicador): LinhaGasto[] {
  return indicador === 'total'
    ? dados.gastos.linhas
    : dados.gastos.linhas.filter((l) => l.categoria === indicador);
}

type ComLocal = Pick<LinhaGasto, 'empresa' | 'empresaId' | 'cidade' | 'filial' | 'filialId'>;

/** Item de local de uma linha (chave para o drill + rótulo). */
export function itemLocal(dados: DadosPainel, dim: DimensaoLocal) {
  const filiais = new Map(dados.opcoes.filiais.map((f) => [f.id, f]));
  return (l: ComLocal): { chave: string; rotulo: string } | null => {
    if (dim === 'empresa') return { chave: l.empresaId ?? '', rotulo: l.empresa ?? 'Sem empresa' };
    if (dim === 'cidade') return l.cidade ? { chave: l.cidade, rotulo: l.cidade } : null;
    if (!l.filialId) return null;
    const f = filiais.get(l.filialId);
    return { chave: l.filialId, rotulo: f ? rotuloFilial(f) : (l.filial ?? 'Unidade') };
  };
}

const CHAVE_DRILL: Record<DimensaoLocal, string> = {
  empresa: 'empresa',
  cidade: 'cidade',
  filial: 'filial_id',
};

function drillLocal(
  widget: WidgetId,
  ctx: ContextoPainel,
  dim: DimensaoLocal,
  itens: ItemRanking[],
) {
  return itens
    .filter((i) => i.chave)
    .map((i) => ({
      rotulo: i.rotulo,
      href: hrefDetalhe(widget, ctx.busca, { [CHAVE_DRILL[dim]]: i.chave }),
    }));
}

function drillMes(widget: WidgetId, ctx: ContextoPainel) {
  return ctx.dados.periodo.meses.map((m) => ({
    rotulo: rotuloMes(m),
    href: hrefDetalhe(widget, ctx.busca, { de: m, ate: m }),
  }));
}

const mesParcial = (ctx: ContextoPainel) =>
  ctx.dados.periodo.incluiMesAtual ? rotuloMes(ctx.dados.periodo.mesAtual) : undefined;

const comValor = (dados: LinhaGrafico[], series: string[]) =>
  dados.some((d) => series.some((s) => Number(d[s]) > 0));

function barrasMes(
  widget: WidgetId,
  ctx: ContextoPainel,
  linhas: LinhaGasto[],
  serie: (l: LinhaGasto) => string | null,
  config: ChartConfig,
  empilhado = false,
): Pick<Visao, 'grafico' | 'drill' | 'vazio'> {
  const series = Object.keys(config);
  const dados = serieMensal(linhas, ctx.dados.periodo.meses, serie, valorGasto, series);
  return {
    grafico: {
      tipo: 'barras',
      dados,
      config,
      series,
      empilhado,
      formato: 'moeda',
      mesParcial: mesParcial(ctx),
    },
    drill: drillMes(widget, ctx),
    vazio: !comValor(dados, series),
  };
}

function horizontais(
  itens: ItemRanking[],
  rotulo: string,
  cor: string,
  formato: FormatoValor,
): Grafico {
  return {
    tipo: 'horizontais',
    dados: itens.map((i) => ({ rotulo: i.rotulo, valor: i.valor })),
    config: { valor: { label: rotulo, color: cor } },
    series: ['valor'],
    formato,
  };
}

function porLocal(
  widget: Indicador,
  ctx: ContextoPainel,
  linhas: LinhaGasto[],
  cor: string,
): Visao {
  const itens = ranking(linhas, itemLocal(ctx.dados, ctx.local), valorGasto, 17);
  return {
    valor: 'local',
    rotulo: `Por ${ROTULO_LOCAL[ctx.local]}`,
    grafico: horizontais(itens, 'Gasto', cor, 'moeda'),
    drill: drillLocal(widget, ctx, ctx.local, itens),
    vazio: itens.length === 0,
  };
}

/** Gasto por unidade (top 17) e por setor: usados no resumo e no total. */
export function porUnidade(ctx: ContextoPainel, indicador: Indicador = 'total'): Visao {
  const itens = ranking(
    linhasDe(ctx.dados, indicador),
    itemLocal(ctx.dados, 'filial'),
    valorGasto,
    17,
  );
  return {
    valor: 'unidade',
    rotulo: 'Por unidade',
    grafico: horizontais(itens, 'Gasto', 'var(--chart-3)', 'moeda'),
    drill: drillLocal(indicador, ctx, 'filial', itens),
    vazio: itens.length === 0,
  };
}

export function porSetor(ctx: ContextoPainel, indicador: Indicador = 'total'): Visao {
  const itens = ranking(
    linhasDe(ctx.dados, indicador),
    (l) => ({ chave: l.departamentoId ?? '', rotulo: l.departamento ?? 'Sem departamento' }),
    valorGasto,
    20,
  );
  return {
    valor: 'setor',
    rotulo: 'Por setor',
    grafico: horizontais(itens, 'Gasto', 'var(--chart-2)', 'moeda'),
    drill: itens
      .filter((i) => i.chave)
      .map((i) => ({
        rotulo: i.rotulo,
        href: hrefDetalhe(indicador, ctx.busca, { departamento: i.chave }),
      })),
    vazio: itens.length === 0,
  };
}

/** Total por categoria no período atual e no anterior. */
export function totaisPorCategoria(dados: DadosPainel) {
  const atual = somarPor(dados.gastos.linhas, (l) => l.categoria, valorGasto);
  const antes = somarPor(dados.gastosAnterior.linhas, (l) => l.categoria, valorGasto);
  const total = [...atual.values()].reduce((a, b) => a + b, 0);
  const totalAntes = [...antes.values()].reduce((a, b) => a + b, 0);
  return { atual, antes, total, totalAntes };
}

function visoesTotal(ctx: ContextoPainel): Visao[] {
  const { dados } = ctx;
  const linhas = dados.gastos.linhas;
  const t = totaisPorCategoria(dados);
  const donut = CATEGORIAS.map((c) => ({
    categoria: c,
    valor: Math.round((t.atual.get(c) ?? 0) * 100) / 100,
  }));
  const evolucao = serieMensal(linhas, dados.periodo.meses, () => 'total', valorGasto, ['total']);
  const empresas = dados.opcoes.empresas;
  const configEmpresas: ChartConfig = Object.fromEntries(
    empresas.map((e, i) => [e.codigo, { label: e.nome, color: CORES[i % CORES.length]! }]),
  );
  const codigoEmpresa = new Map(empresas.map((e) => [e.id, e.codigo]));
  return [
    {
      valor: 'geral',
      rotulo: 'Visão geral',
      grafico: {
        tipo: 'cards',
        cards: CATEGORIAS.map((c) => ({
          rotulo: CONFIG_CATEGORIAS[c].label,
          valor: formatarCompacto(t.atual.get(c) ?? 0),
          variacao: variacao(t.atual.get(c) ?? 0, t.antes.get(c) ?? 0),
          href: hrefDetalhe(c, ctx.busca),
        })),
      },
      vazio: t.total === 0,
    },
    {
      valor: 'mes_tipo',
      rotulo: 'Mês a mês por tipo',
      ...barrasMes('total', ctx, linhas, (l) => l.categoria, CONFIG_CATEGORIAS, true),
    },
    {
      valor: 'evolucao',
      rotulo: 'Total mês a mês',
      grafico: {
        tipo: 'area',
        dados: evolucao,
        config: { total: { label: 'Gasto total', color: 'var(--chart-3)' } },
        series: ['total'],
        formato: 'moeda',
      },
      drill: drillMes('total', ctx),
      vazio: t.total === 0,
    },
    {
      valor: 'composicao',
      rotulo: 'Composição',
      grafico: {
        tipo: 'donut',
        dados: donut,
        config: CONFIG_CATEGORIAS,
        chaveNome: 'categoria',
        chaveValor: 'valor',
        formato: 'moeda',
        rotuloTotal: 'no período',
      },
      vazio: t.total === 0,
    },
    {
      valor: 'mes_combustivel',
      rotulo: 'Mês a mês por combustível',
      ...barrasMes(
        'combustivel',
        ctx,
        linhasDe(dados, 'combustivel'),
        (l) => l.combustivel,
        CONFIG_COMBUSTIVEIS,
      ),
    },
    {
      valor: 'frota',
      rotulo: 'Próprio × locado',
      ...barrasMes('total', ctx, linhas, (l) => l.frota, CONFIG_FROTAS),
    },
    {
      valor: 'empresa',
      rotulo: 'Por empresa',
      ...barrasMes(
        'total',
        ctx,
        linhas,
        (l) => (l.empresaId ? (codigoEmpresa.get(l.empresaId) ?? null) : null),
        configEmpresas,
      ),
    },
    porUnidade(ctx),
    porSetor(ctx),
  ];
}

function visoesCombustivel(ctx: ContextoPainel): Visao[] {
  const linhas = linhasDe(ctx.dados, 'combustivel');
  const valor = somarPor(linhas, (l) => l.combustivel, valorGasto);
  const litros = somarPor(
    linhas,
    (l) => l.combustivel,
    (l) => l.litros ?? 0,
  );
  const tipos = (Object.keys(CONFIG_COMBUSTIVEIS) as (keyof typeof CONFIG_COMBUSTIVEIS)[]).filter(
    (c) => valor.has(c) || c !== 'flex',
  );
  const serieLitros = serieMensal(
    linhas,
    ctx.dados.periodo.meses,
    () => 'litros',
    (l) => l.litros ?? 0,
    ['litros'],
  );
  return [
    {
      valor: 'tipos',
      rotulo: 'Por combustível',
      grafico: {
        tipo: 'cards',
        cards: tipos.map((c) => {
          const v = valor.get(c) ?? 0;
          const l = litros.get(c) ?? 0;
          return {
            rotulo: CONFIG_COMBUSTIVEIS[c].label,
            valor: formatarCompacto(v),
            detalhe: l
              ? `${formatarInteiro(l)} L · R$ ${formatarDecimal(v / l)}/L`
              : 'sem abastecimento',
          };
        }),
      },
      vazio: linhas.length === 0,
    },
    {
      valor: 'mes_combustivel',
      rotulo: 'Mês a mês por combustível',
      ...barrasMes('combustivel', ctx, linhas, (l) => l.combustivel, CONFIG_COMBUSTIVEIS),
    },
    {
      valor: 'litros',
      rotulo: 'Litros',
      grafico: {
        tipo: 'linha',
        dados: serieLitros,
        config: { litros: { label: 'Litros', color: 'var(--chart-1)' } },
        series: ['litros'],
        formato: 'litros',
      },
      drill: drillMes('combustivel', ctx),
      vazio: !comValor(serieLitros, ['litros']),
    },
    porLocal('combustivel', ctx, linhas, 'var(--chart-1)'),
  ];
}

function visoesManutencao(ctx: ContextoPainel): Visao[] {
  const linhas = linhasDe(ctx.dados, 'manutencao');
  const porFrota = somarPor(linhas, (l) => l.frota, valorGasto);
  const total = somar(linhas, valorGasto);
  return [
    {
      valor: 'frota_cards',
      rotulo: 'Própria × locada',
      grafico: {
        tipo: 'cards',
        cards: (['propria', 'locada'] as const).map((f) => ({
          rotulo: `Frota ${CONFIG_FROTAS[f].label.toLowerCase()}`,
          valor: formatarCompacto(porFrota.get(f) ?? 0),
          detalhe: total
            ? `${Math.round(((porFrota.get(f) ?? 0) / total) * 100)} % da manutenção`
            : undefined,
        })),
      },
      vazio: total === 0,
    },
    {
      valor: 'mes_frota',
      rotulo: 'Mês a mês',
      ...barrasMes('manutencao', ctx, linhas, (l) => l.frota, CONFIG_FROTAS),
    },
    {
      valor: 'composicao',
      rotulo: 'Composição',
      grafico: {
        tipo: 'donut',
        dados: (['propria', 'locada'] as const).map((f) => ({
          frota: f,
          valor: Math.round((porFrota.get(f) ?? 0) * 100) / 100,
        })),
        config: CONFIG_FROTAS,
        chaveNome: 'frota',
        chaveValor: 'valor',
        formato: 'moeda',
        rotuloTotal: 'manutenção',
      },
      vazio: total === 0,
    },
    porLocal('manutencao', ctx, linhas, 'var(--chart-2)'),
  ];
}

function visoesLocacao(ctx: ContextoPainel): Visao[] {
  const linhas = linhasDe(ctx.dados, 'locacao');
  const dados = serieMensal(linhas, ctx.dados.periodo.meses, () => 'locacao', valorGasto, [
    'locacao',
  ]);
  return [
    {
      valor: 'evolucao',
      rotulo: 'Evolução',
      grafico: {
        tipo: 'area',
        dados,
        config: { locacao: CONFIG_CATEGORIAS.locacao },
        series: ['locacao'],
        formato: 'moeda',
      },
      drill: drillMes('locacao', ctx),
      vazio: !comValor(dados, ['locacao']),
    },
    porLocal('locacao', ctx, linhas, 'var(--chart-3)'),
  ];
}

/** Regras do período, da que mais bloqueia para a que menos. */
export function rankingRegras(linhas: readonly LinhaBloqueio[], n = 10): ItemRanking[] {
  return ranking(
    linhas,
    (l) => (l.regra ? { chave: l.regra, rotulo: l.regraRotulo ?? l.regra } : null),
    qtd,
    n,
  );
}

function visoesBloqueios(ctx: ContextoPainel): Visao[] {
  const linhas = ctx.dados.bloqueios.linhas;
  const vazio = linhas.length === 0;
  const critico = 'var(--critico)';
  const regras = rankingRegras(linhas);
  const locais = ranking(linhas, itemLocal(ctx.dados, ctx.local), qtd, 17);
  const meses = serieMensal(linhas, ctx.dados.periodo.meses, () => 'quantidade', qtd, [
    'quantidade',
  ]);
  const topRegras = regras.slice(0, 5);
  const configRegras: ChartConfig = Object.fromEntries(
    topRegras.map((r, i) => [
      r.chave.replace(/[^a-z0-9_]/gi, '_'),
      { label: r.rotulo, color: CORES[i]! },
    ]),
  );
  const porRegra = serieMensal(
    linhas,
    ctx.dados.periodo.meses,
    (l) => l.regra?.replace(/[^a-z0-9_]/gi, '_') ?? null,
    qtd,
    Object.keys(configRegras),
  );
  const condutores = ranking(
    linhas,
    (l) => ({ chave: l.condutorId ?? 'sem', rotulo: l.condutor ?? 'Sem condutor' }),
    qtd,
    8,
  );
  const veiculos = ranking(
    linhas,
    (l) => (l.veiculoId ? { chave: l.veiculoId, rotulo: l.veiculo ?? 'Veículo' } : null),
    qtd,
    8,
  );
  return [
    {
      valor: 'regra',
      rotulo: 'Por regra',
      grafico: horizontais(regras, 'Tentativas', critico, 'numero'),
      vazio,
    },
    {
      valor: 'local',
      rotulo: `Por ${ROTULO_LOCAL[ctx.local]}`,
      grafico: horizontais(locais, 'Tentativas', critico, 'numero'),
      drill: drillLocal('bloqueios', ctx, ctx.local, locais),
      vazio,
    },
    {
      valor: 'mes',
      rotulo: 'Mês a mês',
      grafico: {
        tipo: 'barras',
        dados: meses,
        config: { quantidade: { label: 'Tentativas', color: critico } },
        series: ['quantidade'],
        formato: 'numero',
        mesParcial: mesParcial(ctx),
      },
      drill: drillMes('bloqueios', ctx),
      vazio,
    },
    {
      valor: 'mes_regra',
      rotulo: 'Mês a mês por regra',
      grafico: {
        tipo: 'linha',
        dados: porRegra,
        config: configRegras,
        series: Object.keys(configRegras),
        formato: 'numero',
      },
      vazio,
    },
    {
      valor: 'condutor',
      rotulo: 'Por condutor',
      grafico: horizontais(condutores, 'Tentativas', critico, 'numero'),
      vazio,
    },
    {
      valor: 'veiculo',
      rotulo: 'Por veículo',
      grafico: horizontais(veiculos, 'Tentativas', critico, 'numero'),
      vazio,
    },
  ];
}

/** Todas as visões de um widget, na ordem do seletor. */
export function visoesDoWidget(widget: WidgetId, ctx: ContextoPainel): Visao[] {
  switch (widget) {
    case 'total':
      return visoesTotal(ctx);
    case 'combustivel':
      return visoesCombustivel(ctx);
    case 'manutencao':
      return visoesManutencao(ctx);
    case 'locacao':
      return visoesLocacao(ctx);
    case 'bloqueios':
      return visoesBloqueios(ctx);
  }
}

/** Visão escolhida em `?v_<widget>=`; inválida ou ausente = a primeira. */
export function visaoEscolhida(widget: WidgetId, visoes: Visao[], busca: Busca): Visao {
  const v = busca[`v_${widget}`];
  const valor = Array.isArray(v) ? v[0] : v;
  return visoes.find((x) => x.valor === valor) ?? visoes[0]!;
}
