import type { ArtefatoDe } from '@frota/domain';
import { GraficoArtefato, type PropsGrafico } from './grafico';

/**
 * `bars` → barras (deitadas quando há muitas categorias) ou o tipo pedido (#134: pizza, donut,
 * radar, radial, empilhadas...), com o seletor de tipo e a tabela alternativa.
 */
export function ArtefatoBars(props: PropsGrafico & { artefato: ArtefatoDe<'bars'> }) {
  return <GraficoArtefato {...props} />;
}
