// Relatórios gerenciais pela API: gastos e comparativo por filial (GET /indicadores/gastos, C3),
// orçado × realizado (GET /orcamentos/resumo), metas e resultados (GET /metas/resultado) e
// bloqueios (GET /indicadores/bloqueios). Cada aba só busca o que mostra. Filtros e período
// são os mesmos das telas de metas (lib/metas/filtros).
import { z } from 'zod';
import { bloqueiosSchema, gastosSchema, type LinhaBloqueio } from '../indicadores/api';
import {
  ApiError,
  obterOpcoes,
  resultadoSchema,
  type IndicadoresApi,
  type OpcoesFiltro,
} from '../metas/api';
import { resultadoPorFilial, type ResultadoFilialTela } from '../metas/agregar';
import {
  consultaDaApi,
  lerFiltros,
  periodoDaApi,
  rotuloMes,
  rotuloPeriodo,
  type Busca,
  type FiltrosTela,
} from '../metas/filtros';

export const ABAS_RELATORIO = [
  { id: 'gastos', rotulo: 'Gastos' },
  { id: 'filiais', rotulo: 'Comparativo por filial' },
  { id: 'orcamento', rotulo: 'Orçado × realizado' },
  { id: 'metas', rotulo: 'Metas e resultados' },
  { id: 'bloqueios', rotulo: 'Bloqueios' },
] as const;
export type AbaRelatorio = (typeof ABAS_RELATORIO)[number]['id'];

export function lerAba(v: string | string[] | undefined): AbaRelatorio {
  const s = Array.isArray(v) ? v[0] : v;
  return ABAS_RELATORIO.find((a) => a.id === s)?.id ?? 'gastos';
}

export const CATEGORIAS = ['combustivel', 'manutencao', 'locacao'] as const;
export type Categoria = (typeof CATEGORIAS)[number];
export const ROTULO_CATEGORIA: Record<Categoria, string> = {
  combustivel: 'Combustível',
  manutencao: 'Manutenção',
  locacao: 'Locação',
};
type PorCategoria = Record<Categoria, number>;
const zerado = (): PorCategoria => ({ combustivel: 0, manutencao: 0, locacao: 0 });
const somaCategorias = (c: PorCategoria) => c.combustivel + c.manutencao + c.locacao;

// --- gastos -----------------------------------------------------------------------------

export interface DadosGastos {
  total: PorCategoria & { gasto: number };
  serie: (PorCategoria & { mes: string; rotulo: string; gasto: number })[];
  origem: z.output<typeof gastosSchema>['origem'];
}

export function montarGastos(g: z.output<typeof gastosSchema>, meses: string[]): DadosGastos {
  const total = zerado();
  const porMes = new Map(meses.map((m) => [m, zerado()]));
  for (const l of g.linhas) {
    if (!l.categoria) continue;
    total[l.categoria] += l.valor;
    if (l.mes) {
      const m = porMes.get(l.mes) ?? zerado();
      m[l.categoria] += l.valor;
      porMes.set(l.mes, m);
    }
  }
  return {
    total: { ...total, gasto: somaCategorias(total) },
    serie: [...porMes]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mes, c]) => ({ ...c, mes, rotulo: rotuloMes(mes), gasto: somaCategorias(c) })),
    origem: g.origem,
  };
}

// --- comparativo por filial -------------------------------------------------------------

export interface LinhaFilial extends PorCategoria {
  filialId: string;
  filial: string;
  gasto: number;
}

export function montarFiliais(g: z.output<typeof gastosSchema>): LinhaFilial[] {
  const porFilial = new Map<string, LinhaFilial>();
  for (const l of g.linhas) {
    if (!l.categoria) continue;
    const id = l.filialId ?? 'sem-filial';
    const f = porFilial.get(id) ?? {
      filialId: id,
      filial: l.filial ?? l.cidade ?? 'Sem filial',
      gasto: 0,
      ...zerado(),
    };
    f[l.categoria] += l.valor;
    f.gasto += l.valor;
    porFilial.set(id, f);
  }
  return [...porFilial.values()].sort(
    (a, b) => b.gasto - a.gasto || a.filial.localeCompare(b.filial),
  );
}

// --- orçado × realizado -----------------------------------------------------------------

/** Colunas do orçado × realizado: as categorias do orçamento (planilha Custo Operacional). */
export const GRUPOS_ORCAMENTO = {
  combustivel: [
    'combustivel_gasolina',
    'combustivel_etanol',
    'combustivel_diesel',
    'oleo_lubrificantes',
    'arla',
  ],
  locacao: ['locacao_automovel', 'locacao_caminhao', 'rastreador'],
  manutencao: ['locacao_manutencao_multa', 'manutencao_frota'],
} as const satisfies Record<Categoria, readonly string[]>;

const grupoDe = (categoria: string): Categoria | null =>
  (Object.entries(GRUPOS_ORCAMENTO).find(([, cs]) =>
    (cs as readonly string[]).includes(categoria),
  )?.[0] as Categoria | undefined) ?? null;

const totalSchema = z.object({
  previsto: z.number(),
  realizado: z.number(),
  previsto_apurado: z.number(),
});
export const resumoOrcamentoSchema = z.object({
  ano: z.number(),
  total: totalSchema,
  grupos: z.array(
    totalSchema.extend({
      area: z.string().optional(),
      categoria: z.string().optional(),
    }),
  ),
});

export type TomOrcado = 'sucesso' | 'atencao' | 'critico' | 'neutro';

export interface ValorOrcado {
  previsto: number;
  realizado: number;
  /** realizado − previsto dos meses já apurados (positivo = gastou mais). */
  desvio: number;
  /** realizado ÷ previsto apurado (1 = 100 % da meta); null sem previsto apurado. */
  pctMeta: number | null;
  tom: TomOrcado;
}

export interface OrcadoRealizado {
  ano: number;
  rotuloPeriodo: string;
  linhas: ({ area: string } & Record<Categoria, ValorOrcado>)[];
  total: Record<Categoria | 'geral', ValorOrcado>;
}

interface Acumulado {
  previsto: number;
  realizado: number;
  apurado: number;
}
const vazio = (): Acumulado => ({ previsto: 0, realizado: 0, apurado: 0 });
const arred = (n: number) => Math.round(n * 100) / 100;

/** Desvio e % da meta. Até 100 % = dentro; até 105 % = atenção; acima = estourado. */
export function compararOrcado(a: Acumulado): ValorOrcado {
  const pctMeta = a.apurado > 0 ? a.realizado / a.apurado : null;
  return {
    previsto: arred(a.previsto),
    realizado: arred(a.realizado),
    desvio: arred(a.realizado - a.apurado),
    pctMeta,
    tom:
      pctMeta === null
        ? 'neutro'
        : pctMeta <= 1
          ? 'sucesso'
          : pctMeta <= 1.05
            ? 'atencao'
            : 'critico',
  };
}

export function montarOrcado(
  r: z.output<typeof resumoOrcamentoSchema>,
  rotulo: string,
): OrcadoRealizado {
  const areas = new Map<string, Record<Categoria, Acumulado>>();
  const totais: Record<Categoria | 'geral', Acumulado> = {
    combustivel: vazio(),
    manutencao: vazio(),
    locacao: vazio(),
    geral: vazio(),
  };
  const somar = (alvo: Acumulado, g: z.output<typeof totalSchema>) => {
    alvo.previsto += g.previsto;
    alvo.realizado += g.realizado;
    alvo.apurado += g.previsto_apurado;
  };
  for (const g of r.grupos) {
    const grupo = grupoDe(g.categoria ?? '');
    if (!grupo || !g.area) continue;
    const area = areas.get(g.area) ?? {
      combustivel: vazio(),
      manutencao: vazio(),
      locacao: vazio(),
    };
    somar(area[grupo], g);
    somar(totais[grupo], g);
    somar(totais.geral, g);
    areas.set(g.area, area);
  }
  return {
    ano: r.ano,
    rotuloPeriodo: rotulo,
    linhas: [...areas]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([area, c]) => ({
        area,
        combustivel: compararOrcado(c.combustivel),
        manutencao: compararOrcado(c.manutencao),
        locacao: compararOrcado(c.locacao),
      })),
    total: {
      combustivel: compararOrcado(totais.combustivel),
      manutencao: compararOrcado(totais.manutencao),
      locacao: compararOrcado(totais.locacao),
      geral: compararOrcado(totais.geral),
    },
  };
}

/**
 * O orçamento é por ano: o período vai do 1º mês pedido dentro do ano de `ate` até `ate`.
 * `/orcamentos/resumo` aceita uma empresa só: com várias no filtro global, vai sem empresa
 * (a unidade, se escolhida, continua valendo).
 */
export function consultaOrcamento(f: FiltrosTela, agora: Date) {
  const { de, ate } = periodoDaApi(f, agora);
  const ano = ate.slice(0, 4);
  const deMes = de.slice(0, 4) === ano ? de : `${ano}-01`;
  const empresas = f.empresa?.split(',') ?? [];
  return {
    consulta: {
      agrupar: 'area_categoria',
      ano,
      de_mes: deMes,
      ate_mes: ate,
      empresa_id: empresas.length === 1 ? empresas[0] : undefined,
      filial_id: f.filial,
    },
    rotulo: rotuloPeriodo({ de: deMes, ate }),
  };
}

// --- bloqueios --------------------------------------------------------------------------

export interface DadosBloqueios {
  total: number;
  veiculos: number;
  porMotivo: { motivo: string; total: number }[];
  porVeiculo: { placa: string; filial: string; total: number }[];
}

export function montarBloqueios(porRegra: LinhaBloqueio[], porVeiculo: LinhaBloqueio[]) {
  const total = porRegra.reduce((t, l) => t + l.quantidade, 0);
  return {
    total,
    veiculos: porVeiculo.filter((l) => l.veiculo).length,
    porMotivo: porRegra
      .map((l) => ({ motivo: l.regraRotulo ?? l.regra ?? 'Sem regra', total: l.quantidade }))
      .sort((a, b) => b.total - a.total),
    porVeiculo: porVeiculo
      .map((l) => ({
        placa: l.veiculo ?? 'Sem placa',
        filial: l.filial ?? l.cidade ?? 'Sem filial',
        total: l.quantidade,
      }))
      .sort((a, b) => b.total - a.total || a.placa.localeCompare(b.placa)),
  } satisfies DadosBloqueios;
}

// --- carga da tela ----------------------------------------------------------------------

export type DadosAba =
  | { aba: 'gastos'; gastos: DadosGastos }
  | { aba: 'filiais'; filiais: LinhaFilial[] }
  | { aba: 'orcamento'; orcado: OrcadoRealizado }
  | { aba: 'metas'; metas: ResultadoFilialTela[] }
  | { aba: 'bloqueios'; bloqueios: DadosBloqueios };

export type TelaRelatorios =
  | {
      ok: true;
      filtros: FiltrosTela;
      rotuloPeriodo: string;
      opcoes: OpcoesFiltro;
      dados: DadosAba;
    }
  | { ok: false; erro: string };

/** Meses AAAA-MM de `de` a `ate`. */
function meses({ de, ate }: { de: string; ate: string }): string[] {
  const lista: string[] = [];
  let [a, m] = de.split('-').map(Number) as [number, number];
  while (lista.length < 24) {
    const mes = `${a}-${String(m).padStart(2, '0')}`;
    if (mes > ate) break;
    lista.push(mes);
    m += 1;
    if (m > 12) [a, m] = [a + 1, 1];
  }
  return lista;
}

async function dadosDaAba(
  api: IndicadoresApi,
  aba: AbaRelatorio,
  f: FiltrosTela,
  agora: Date,
): Promise<DadosAba> {
  const consulta = consultaDaApi(f, agora);
  switch (aba) {
    case 'gastos': {
      const g = await api.get('/indicadores/gastos', gastosSchema, {
        ...consulta,
        agrupar: 'mes,categoria',
      });
      return { aba, gastos: montarGastos(g, meses(periodoDaApi(f, agora))) };
    }
    case 'filiais': {
      const g = await api.get('/indicadores/gastos', gastosSchema, {
        ...consulta,
        agrupar: 'filial,categoria',
      });
      return { aba, filiais: montarFiliais(g) };
    }
    case 'orcamento': {
      const o = consultaOrcamento(f, agora);
      const r = await api.get('/orcamentos/resumo', resumoOrcamentoSchema, o.consulta);
      return { aba, orcado: montarOrcado(r, o.rotulo) };
    }
    case 'metas': {
      const r = await api.get('/metas/resultado', resultadoSchema, consulta);
      return { aba, metas: resultadoPorFilial(r.linhas) };
    }
    case 'bloqueios': {
      const [porRegra, porVeiculo] = await Promise.all([
        api.get('/indicadores/bloqueios', bloqueiosSchema, { ...consulta, agrupar: 'regra' }),
        api.get('/indicadores/bloqueios', bloqueiosSchema, {
          ...consulta,
          agrupar: 'veiculo,filial',
        }),
      ]);
      return { aba, bloqueios: montarBloqueios(porRegra.linhas, porVeiculo.linhas) };
    }
  }
}

export async function carregarRelatorios(
  api: IndicadoresApi,
  aba: AbaRelatorio,
  busca: Busca,
  agora: Date,
): Promise<TelaRelatorios> {
  const filtros = lerFiltros(busca);
  try {
    const [opcoes, dados] = await Promise.all([
      obterOpcoes(api),
      dadosDaAba(api, aba, filtros, agora),
    ]);
    return {
      ok: true,
      filtros,
      rotuloPeriodo: rotuloPeriodo(periodoDaApi(filtros, agora)),
      opcoes,
      dados,
    };
  } catch (e) {
    return {
      ok: false,
      erro: e instanceof ApiError ? e.message : 'Não foi possível carregar o relatório.',
    };
  }
}
