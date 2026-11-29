import type { ArtefatoDe } from '@frota/domain';
import { Timeline } from '@frota/ui';
import { formatarDataHora } from '@/lib/formatar';
import { MolduraArtefato, type PropsArtefato } from './moldura';

/** `timeline` → linha do tempo (mais recente primeiro), no fuso de Cuiabá. */
export function ArtefatoTimeline({
  artefato: a,
  recorte,
  destino,
  acoes,
}: PropsArtefato<ArtefatoDe<'timeline'>>) {
  const eventos = [...a.events].sort((x, y) => y.at.localeCompare(x.at));
  return (
    <MolduraArtefato
      titulo={a.title}
      subtitulo={a.subtitle}
      recorte={recorte}
      destino={destino}
      acoes={acoes}
      nota={a.note}
    >
      <div className="relative max-h-[28rem] overflow-auto">
        <Timeline
          rotulo={a.title}
          itens={eventos.map((e, i) => ({
            id: `${e.at}-${i}`,
            quando: formatarDataHora(new Date(e.at)),
            titulo: e.text,
            tipo: e.type || undefined,
          }))}
        />
      </div>
    </MolduraArtefato>
  );
}
