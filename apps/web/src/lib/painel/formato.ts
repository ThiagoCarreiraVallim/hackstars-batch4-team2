// Números do painel: valor compacto (como `fmtK`) e variação contra o período anterior (como
// `delta`). Para gasto e bloqueio, subir é ruim (vermelho) e cair é bom (verde).
import type { KpiDelta } from '@frota/ui';
import { formatarMoeda } from '../formatar';

const DUAS = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const INTEIRO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const UMA = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** ≥ 1 mi "R$ 1,23 mi"; ≥ 10 mil "R$ 123 mil"; senão moeda. */
export function formatarCompacto(valor: number): string {
  const abs = Math.abs(valor);
  if (abs >= 1_000_000) return `R$ ${DUAS.format(valor / 1_000_000)} mi`;
  if (abs >= 10_000) return `R$ ${INTEIRO.format(valor / 1_000)} mil`;
  return formatarMoeda(valor);
}

export function formatarInteiro(valor: number): string {
  return INTEIRO.format(valor);
}

export function formatarDecimal(valor: number): string {
  return UMA.format(valor);
}

export interface Variacao {
  /** "▲ +12 %", "▼ −8 %", "= 0 %" ou "sem período anterior". */
  texto: string;
  tom: 'critico' | 'ok' | 'neutro';
  /** Para o `KpiCard`; null quando não há período anterior. */
  delta: KpiDelta | null;
}

/** Variação percentual de `atual` sobre `anterior`. */
export function variacao(atual: number, anterior: number): Variacao {
  if (!anterior) return { texto: 'sem período anterior', tom: 'neutro', delta: null };
  const pct = Math.round(((atual - anterior) / anterior) * 100);
  if (pct === 0) {
    return {
      texto: '= 0 %',
      tom: 'neutro',
      delta: { valor: '0 %', direcao: 'estavel', descricao: 'igual ao período anterior' },
    };
  }
  const sobe = pct > 0;
  const valor = `${sobe ? '+' : '−'}${Math.abs(pct)} %`;
  return {
    texto: `${sobe ? '▲' : '▼'} ${valor}`,
    tom: sobe ? 'critico' : 'ok',
    delta: {
      valor,
      direcao: sobe ? 'sobe' : 'desce',
      tom: sobe ? 'critico' : 'ok',
      descricao: `${sobe ? 'alta' : 'queda'} de ${Math.abs(pct)} % sobre o período anterior`,
    },
  };
}

/** Fração do total (0..1); total 0 = 0. */
export function fracao(parte: number, total: number): number {
  return total ? parte / total : 0;
}
