// Um cartão por `kind` (artefatos.ts). `kind` desconhecido não desenha nada: o evento já passou
// pelo zod no stream e no histórico, e esta troca é a última barreira contra cartão quebrado.
import type { EventoArtifact } from '@frota/domain';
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
}

export function Artefato({ artefato: a, chamada, permitidos, nomes }: ArtefatoProps) {
  const recorte = recorteDoArtefato(a, chamada, nomes);
  const destino = destinoDoArtefato(a, chamada, permitidos);
  switch (a.kind) {
    case 'metric':
      return <ArtefatoMetric artefato={a} recorte={recorte} destino={destino} />;
    case 'bars':
      return <ArtefatoBars artefato={a} recorte={recorte} destino={destino} />;
    case 'series':
      return <ArtefatoSeries artefato={a} recorte={recorte} destino={destino} />;
    case 'report':
      return <ArtefatoReport artefato={a} recorte={recorte} destino={destino} />;
    case 'comparison':
      return <ArtefatoComparison artefato={a} recorte={recorte} destino={destino} />;
    case 'list':
      return (
        <ArtefatoList
          artefato={a}
          recorte={recorte}
          destino={destino}
          linkDoItem={(id, i) => linkDoItem(id, chamada, permitidos, i)}
        />
      );
    case 'timeline':
      return <ArtefatoTimeline artefato={a} recorte={recorte} destino={destino} />;
    case 'file':
      return <ArtefatoFile artefato={a} recorte={recorte} destino={destino} />;
    default:
      return null;
  }
}
