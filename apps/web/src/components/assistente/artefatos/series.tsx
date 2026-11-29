import type { ArtefatoDe } from '@frota/domain';
import { GraficoArtefato, type PropsGrafico } from './grafico';

/** `series` → linha mês a mês ou o tipo pedido (#134: área, barras, empilhados), com a tabela. */
export function ArtefatoSeries(props: PropsGrafico & { artefato: ArtefatoDe<'series'> }) {
  return <GraficoArtefato {...props} />;
}
