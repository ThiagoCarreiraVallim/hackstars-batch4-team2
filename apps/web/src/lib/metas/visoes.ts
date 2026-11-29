// Visões do card "Tendência das metas" e o tipo de gráfico padrão de cada uma (protótipo v14).
import type { SerieGrafico, TipoGrafico } from '@/components/metas/grafico-serie-tempo';
import { ROTULOS_COMBUSTIVEL, tiposComGasto } from './agregar';
import type { LinhaResultado } from './api';

export const VISOES_METAS = [
  { valor: 'gastos', rotulo: 'Gastos x meta' },
  { valor: 'combustivel', rotulo: 'Combustível por tipo' },
  { valor: 'manutencao', rotulo: 'Manutenção' },
  { valor: 'custo_km', rotulo: 'Custo por km' },
  { valor: 'checklists', rotulo: 'Checklists em dia' },
] as const;
export type VisaoMetas = (typeof VISOES_METAS)[number]['valor'];

export function lerVisaoMetas(v: string | string[] | undefined): VisaoMetas {
  const s = Array.isArray(v) ? v[0] : v;
  return VISOES_METAS.some((x) => x.valor === s) ? (s as VisaoMetas) : 'gastos';
}

export const DICA_META = '100% = meta. Abaixo de 100%, gastou menos que a meta.';
const COR_TIPO: Record<string, string> = {
  etanol: 'var(--chart-4)',
  gasolina: 'var(--chart-5)',
  diesel: 'var(--chart-6)',
  diesel_s10: 'var(--chart-6)',
  gnv: 'var(--chart-3)',
};

export interface GraficoVisao {
  titulo: string;
  dica: string;
  series: SerieGrafico[];
  padrao: TipoGrafico;
  /** Linha de referência em fração (1 = 100 %). */
  meta: number;
}

export function seriesDaVisao(visao: VisaoMetas, linhas: readonly LinhaResultado[]): GraficoVisao {
  const titulo = VISOES_METAS.find((v) => v.valor === visao)!.rotulo;
  switch (visao) {
    case 'combustivel':
      return {
        titulo,
        dica: `${DICA_META} Cada tipo de combustível comparado com a meta.`,
        series: [
          { chave: 'combustivel', rotulo: 'Total', cor: 'var(--chart-1)' },
          ...tiposComGasto(linhas).map((t) => ({
            chave: t,
            rotulo: ROTULOS_COMBUSTIVEL[t] ?? t,
            cor: COR_TIPO[t] ?? 'var(--chart-2)',
          })),
        ],
        padrao: 'separados',
        meta: 1,
      };
    case 'manutencao':
      return {
        titulo,
        dica: DICA_META,
        series: [{ chave: 'manutencao', rotulo: 'Manutenção', cor: 'var(--chart-2)' }],
        padrao: 'linhas',
        meta: 1,
      };
    case 'custo_km':
      return {
        titulo,
        dica: DICA_META,
        series: [{ chave: 'custoKm', rotulo: 'Custo por km', cor: 'var(--chart-3)' }],
        padrao: 'linhas',
        meta: 1,
      };
    case 'checklists':
      return {
        titulo,
        dica: 'Meta: 90% dos checklists em dia. Acima da linha tracejada, dentro da meta.',
        series: [{ chave: 'checklists', rotulo: 'Checklists em dia', cor: 'var(--chart-4)' }],
        padrao: 'linhas',
        meta: 0.9,
      };
    default:
      return {
        titulo,
        dica: DICA_META,
        series: [
          { chave: 'combustivel', rotulo: 'Combustível', cor: 'var(--chart-1)' },
          { chave: 'manutencao', rotulo: 'Manutenção', cor: 'var(--chart-2)' },
          { chave: 'custoKm', rotulo: 'Custo por km', cor: 'var(--chart-3)' },
        ],
        padrao: 'linhas',
        meta: 1,
      };
  }
}
