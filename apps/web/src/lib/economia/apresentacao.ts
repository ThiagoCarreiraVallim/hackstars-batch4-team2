// Lógica da aba "Economia de preço" (F11): período pela URL, série do gráfico, cobertura e
// textos. Tudo puro, para a página ficar fina e o teste não precisar de rede.
import { mesCuiaba, type ProdutoPosto } from '@frota/domain';
import type { ChartConfig, LinhaGrafico } from '@frota/ui';
import type { Economia, FiltrosEconomia } from './api';

export const PERIODOS = [
  { valor: 'mes', rotulo: 'Mês atual', meses: 1 },
  { valor: '3m', rotulo: '3 meses', meses: 3 },
  { valor: '6m', rotulo: '6 meses', meses: 6 },
  { valor: '12m', rotulo: '12 meses', meses: 12 },
] as const;
export type Periodo = (typeof PERIODOS)[number]['valor'];
export const PERIODO_PADRAO: Periodo = '6m';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

/** AAAA-MM somado de `n` meses (negativo volta). */
export function somarMeses(mes: string, n: number): string {
  const [ano, m] = mes.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(ano, m - 1 + n, 1)).toISOString().slice(0, 7);
}

export type Busca = Record<string, string | string[] | undefined>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Período e filtros vindos da URL. `de`/`ate` explícitos valem mais que o chip. */
export function lerFiltros(
  busca: Busca,
  agora: Date,
): { periodo: Periodo | null; filtros: FiltrosEconomia } {
  const atual = mesCuiaba(agora);
  const de = um(busca.de);
  const ate = um(busca.ate);
  const extras = {
    empresas: [busca.empresa]
      .flat()
      .flatMap((v) => (v ?? '').split(','))
      .filter((v) => UUID.test(v)),
    filialId: UUID.test(um(busca.filial_id) ?? '') ? um(busca.filial_id) : undefined,
    departamentoId: UUID.test(um(busca.departamento) ?? '') ? um(busca.departamento) : undefined,
  };
  if (de && ate && MES.test(de) && MES.test(ate) && de <= ate) {
    return { periodo: null, filtros: { de, ate, ...extras } };
  }
  const escolhido = PERIODOS.find((p) => p.valor === um(busca.periodo)) ?? PERIODOS[2];
  return {
    periodo: escolhido.valor,
    filtros: { de: somarMeses(atual, 1 - escolhido.meses), ate: atual, ...extras },
  };
}

/** Link de um chip de período, mantendo os outros filtros da URL. */
export function hrefPeriodo(busca: Busca, periodo: Periodo): string {
  const q = new URLSearchParams();
  for (const chave of ['empresa', 'filial_id', 'departamento']) {
    const v = um(busca[chave]);
    if (v) q.set(chave, v);
  }
  q.set('periodo', periodo);
  return `/painel/economia?${q}`;
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "2031-05" → "mai/2031". */
export function rotuloMes(mes: string): string {
  const [ano, m] = mes.split('-').map(Number) as [number, number];
  return `${MESES[m - 1] ?? mes}/${ano}`;
}

export const CONFIG_ECONOMIA = {
  conservadora: { label: 'Conservadora (25 % mais baratos)', color: 'var(--chart-2)' },
  maxima: { label: 'Máxima (menor preço)', color: 'var(--chart-1)' },
} satisfies ChartConfig;

/**
 * Barras do gráfico: uma por mês (com várias empresas, uma por mês e empresa, já que o Prime
 * não separa a economia por unidade). `mesParcial` = rótulo do mês em andamento.
 */
export function serieMensal(
  dados: Economia,
  agora: Date,
): { linhas: LinhaGrafico[]; mesParcial?: string } {
  const empresas = new Set(dados.porMes.map((m) => m.empresa));
  const variasEmpresas = empresas.size > 1;
  const linhas = dados.porMes.map((m) => ({
    rotulo: variasEmpresas ? `${rotuloMes(m.mes)} · ${m.empresa}` : rotuloMes(m.mes),
    conservadora: m.economiaConservadora,
    maxima: m.economiaMaxima,
  }));
  const atual = mesCuiaba(agora);
  const temAtual = dados.porMes.some((m) => m.mes === atual);
  return { linhas, mesParcial: temAtual && !variasEmpresas ? rotuloMes(atual) : undefined };
}

/** Fração dos abastecimentos com preço de referência; null sem abastecimentos. */
export function fracaoCobertura(dados: Economia): number | null {
  const { comReferencia, total } = dados.cobertura;
  return total > 0 ? comReferencia / total : null;
}

/** Cobertura baixa (< 50 %) pede o aviso sobre a coleta de preços da rede. */
export function coberturaBaixa(dados: Economia): boolean {
  const f = fracaoCobertura(dados);
  return f !== null && f < 0.5;
}

export const AVISO_COBERTURA = 'A coleta de preços da rede ainda cobre poucas cidades (ver #52).';

const ROTULOS_PRODUTO: Record<ProdutoPosto, string> = {
  gasolina: 'Gasolina',
  etanol: 'Etanol',
  diesel: 'Diesel',
  diesel_s10: 'Diesel S10',
};
export const rotuloProduto = (p: ProdutoPosto) => ROTULOS_PRODUTO[p];

const limpar = (s: string) => s.replace(/\u00a0/g, ' ');
const precoLitro = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});
const umaCasa = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const inteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

/** R$/L com 3 casas; null vira "—". */
export function formatarPrecoLitro(v: number | null): string {
  return v === null ? '—' : `${limpar(precoLitro.format(v))}/L`;
}

/** 5,3 → "5,3 %". */
export function formatarPorcento(v: number | null): string {
  return v === null ? '—' : `${umaCasa.format(v)} %`;
}

export function formatarLitros(v: number): string {
  return `${inteiro.format(v)} L`;
}

/** "Últimos 6 meses · jan/2031 a jun/2031" ou "mai/2031". */
export function rotuloPeriodo(f: Pick<FiltrosEconomia, 'de' | 'ate'>): string {
  return f.de === f.ate ? rotuloMes(f.de) : `${rotuloMes(f.de)} a ${rotuloMes(f.ate)}`;
}
