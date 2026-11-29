// Números da visão personalizada: R$ pt-BR, litros com "L" e bloqueios inteiros. O eixo dos
// gráficos usa "mil"/"mi" pelo formato `moeda` dos wrappers (eixo compacto).
import type { FormatoValor } from '@frota/ui';
import { formatarMoeda } from '../formatar';
import type { IndicadorVisao } from './config';

const INTEIRO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const UMA = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const limpar = (s: string) => s.replace(/\u00a0/g, ' ');

/** Valor de uma célula da tabela. */
export function formatarMedida(indicador: IndicadorVisao, valor: number): string {
  if (indicador === 'litros') return `${INTEIRO.format(valor)} L`;
  if (indicador === 'bloqueios') return INTEIRO.format(Math.round(valor));
  return formatarMoeda(valor);
}

/** Total compacto para o selo: "R$ 1,2 mi", "R$ 48 mil", "12.345 L", "87 bloqueios". */
export function formatarTotal(indicador: IndicadorVisao, valor: number): string {
  if (indicador === 'litros') return `${INTEIRO.format(valor)} L`;
  if (indicador === 'bloqueios') {
    const n = Math.round(valor);
    return `${INTEIRO.format(n)} ${n === 1 ? 'bloqueio' : 'bloqueios'}`;
  }
  const abs = Math.abs(valor);
  if (abs >= 1_000_000) return limpar(`R$ ${UMA.format(valor / 1_000_000)} mi`);
  if (abs >= 1_000) return limpar(`R$ ${INTEIRO.format(valor / 1_000)} mil`);
  return formatarMoeda(valor);
}

/** Formato dos wrappers de gráfico (@frota/ui). */
export function formatoGrafico(indicador: IndicadorVisao): FormatoValor {
  if (indicador === 'litros') return 'litros';
  if (indicador === 'bloqueios') return 'numero';
  return 'moeda';
}

/** Fração em "%" inteiro ("37 %"). */
export function formatarFracao(parte: number, total: number): string {
  return `${total ? Math.round((parte / total) * 100) : 0} %`;
}
