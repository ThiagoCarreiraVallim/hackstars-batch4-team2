// Um cartão por `kind` (artefatos.ts). `kind` desconhecido não desenha nada: o evento já passou
// pelo zod no stream e no histórico, e esta troca é a última barreira contra cartão quebrado.
import type { EventoArtifact, VisualGrafico } from '@frota/domain';
import type { ReactNode } from 'react';
import {
  destinoDoArtefato,
  linkDoItem,
  recorteDoArtefato,
  type NomesRecorte,
} from '@/lib/assistente/destino';
import type { ChamadaFerramenta } from '@/lib/assistente/estado';
import { ArtefatoBars } from './bars';
import { ArtefatoComparison } from './comparison';
import { ArtefatoFile } from './file';
import { ArtefatoList } from './list';
import { ArtefatoMetric } from './metric';
import { ArtefatoReport } from './report';
import { ArtefatoSeries } from './series';
import { ArtefatoTimeline } from './timeline';

export interface ArtefatoProps {
  artefato: EventoArtifact;
  /** A chamada da ferramenta que gerou o artefato (ao vivo); no histórico, ausente. */
  chamada?: ChamadaFerramenta;
  /** hrefs do menu da pessoa (o "Abrir no painel" só leva a tela que ela vê). */
  permitidos: readonly string[];
  nomes: NomesRecorte;
  /** Botões extras no rodapé do cartão (o "Fixar no painel" do assistente, #107). */
  acoes?: ReactNode;
  /** A pessoa trocou o tipo do gráfico (`bars`/`series`, #134). */
  onVisual?: (v: VisualGrafico) => void;
  /** Seletor de tipo travado (ex.: o widget gravando). */
  travado?: boolean;
}

export function Artefato({
  artefato: a,
  chamada,
  permitidos,
  nomes,
  acoes,
  onVisual,
  travado,
}: ArtefatoProps) {
  const recorte = recorteDoArtefato(a, chamada, nomes);
  const destino = destinoDoArtefato(a, chamada, permitidos);
  switch (a.kind) {
    case 'metric':
      return <ArtefatoMetric artefato={a} recorte={recorte} destino={destino} acoes={acoes} />;
    case 'bars':
      return (
        <ArtefatoBars
          artefato={a}
          recorte={recorte}
          destino={destino}
          acoes={acoes}
          onVisual={onVisual}
          travado={travado}
        />
      );
    case 'series':
      return (
        <ArtefatoSeries
          artefato={a}
          recorte={recorte}
          destino={destino}
          acoes={acoes}
          onVisual={onVisual}
          travado={travado}
        />
      );
    case 'report':
      return <ArtefatoReport artefato={a} recorte={recorte} destino={destino} acoes={acoes} />;
    case 'comparison':
      return <ArtefatoComparison artefato={a} recorte={recorte} destino={destino} acoes={acoes} />;
    case 'list':
      return (
        <ArtefatoList
          artefato={a}
          recorte={recorte}
          destino={destino}
          acoes={acoes}
          linkDoItem={(id, i) => linkDoItem(id, chamada, permitidos, i)}
        />
      );
    case 'timeline':
      return <ArtefatoTimeline artefato={a} recorte={recorte} destino={destino} acoes={acoes} />;
    case 'file':
      return <ArtefatoFile artefato={a} recorte={recorte} destino={destino} />;
    default:
      return null;
  }
}
