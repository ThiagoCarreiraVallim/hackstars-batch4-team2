/**
 * Formatos de valor dos gráficos. É um nome (e não uma função) para a página, que é Server
 * Component, poder passar como prop para o gráfico, que é Client Component.
 */
export type FormatoValor =
  'numero' | 'moeda' | 'moeda-compacta' | 'percentual' | 'km' | 'km-por-litro' | 'litros';

/** Linha de dados de um gráfico: categoria (string) + séries (números). */
export type LinhaGrafico = Record<string, string | number | null | undefined>;

const NUMERO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const MOEDA = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});
const MOEDA_COMPACTA = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const PERCENTUAL = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 });

/** Formata em pt-BR. `percentual` recebe fração (0,25 → "25%"). Valor vazio vira "—". */
export function formatarValor(valor: unknown, formato: FormatoValor = 'numero'): string {
  const n = typeof valor === 'number' ? valor : Number(valor);
  if (valor === null || valor === undefined || valor === '' || Number.isNaN(n)) return '—';
  switch (formato) {
    case 'moeda':
      return MOEDA.format(n);
    case 'moeda-compacta':
      return MOEDA_COMPACTA.format(n);
    case 'percentual':
      return PERCENTUAL.format(n);
    case 'km':
      return `${NUMERO.format(n)} km`;
    case 'km-por-litro':
      return `${NUMERO.format(n)} km/L`;
    case 'litros':
      return `${NUMERO.format(n)} L`;
    default:
      return NUMERO.format(n);
  }
}

/** Soma uma série (ignora vazios). */
export function somarSerie(dados: LinhaGrafico[], chave: string): number {
  return dados.reduce((total, linha) => {
    const v = Number(linha[chave]);
    return Number.isFinite(v) ? total + v : total;
  }, 0);
}
