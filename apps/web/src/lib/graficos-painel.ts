// Dados dos gráficos de referência do Painel (exemplo para as próximas telas): a página só
// passa o resultado para GraficoBarrasHorizontais/GraficoDonut de @frota/ui.
import type { ChartConfig, LinhaGrafico } from '@frota/ui';
import type { OrcadoRealizado } from './dados';

/** Cores fixas da paleta FrotAI (theme.css): Combustível = chart-1, Locação = chart-3. */
export const CONFIG_CUSTO = {
  combustivel: { label: 'Combustível', color: 'var(--chart-1)' },
  locacao: { label: 'Locação', color: 'var(--chart-3)' },
} satisfies ChartConfig;

/** Realizado por área (combustível + locação), da maior para a menor. */
export function custoPorArea(orcado: OrcadoRealizado): LinhaGrafico[] {
  return orcado.linhas
    .map((l) => ({
      area: l.area,
      combustivel: l.combustivel.realizado,
      locacao: l.locacao.realizado,
    }))
    .sort((a, b) => b.combustivel + b.locacao - (a.combustivel + a.locacao));
}

/** Composição do realizado no período (fatias do donut). */
export function composicaoCusto(orcado: OrcadoRealizado): LinhaGrafico[] {
  return [
    { categoria: 'combustivel', valor: orcado.total.combustivel.realizado },
    { categoria: 'locacao', valor: orcado.total.locacao.realizado },
  ];
}
