import type { ArtefatoDe } from '@frota/domain';
import { buttonVariants, cn } from '@frota/ui';
import { DownloadIcon, FileTextIcon } from 'lucide-react';
import { formatarBytes } from '@/lib/assistente/formato';
import { formatarDataHora } from '@/lib/formatar';
import { MolduraArtefato, type PropsArtefato } from './moldura';

/** Só http(s): o schema aceita qualquer URL válida, e `javascript:` também é URL. */
export function urlSegura(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

const TIPOS: Record<string, string> = {
  'application/pdf': 'PDF',
  'text/csv': 'CSV',
  'image/png': 'Imagem PNG',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Planilha Excel',
};

/** `file` → cartão de download (relatório gerado pelo agente). */
export function ArtefatoFile({
  artefato: a,
  recorte,
  destino,
  agora = new Date(),
}: PropsArtefato<ArtefatoDe<'file'>> & { agora?: Date }) {
  const url = urlSegura(a.url);
  const vencido = a.expires ? new Date(a.expires) <= agora : false;
  const detalhes = [
    TIPOS[a.mimetype] ?? a.mimetype,
    a.size !== undefined ? formatarBytes(a.size) : null,
    a.expires
      ? vencido
        ? 'Link vencido: peça de novo ao assistente'
        : `Vale até ${formatarDataHora(new Date(a.expires))}`
      : null,
  ].filter(Boolean);
  return (
    <MolduraArtefato
      titulo={a.title}
      subtitulo={a.subtitle}
      recorte={recorte}
      destino={destino}
      nota={a.note}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
        >
          <FileTextIcon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium text-ink">{a.name}</span>
          <span className="text-sm text-muted-foreground">{detalhes.join(' · ')}</span>
        </div>
        {url && !vencido && (
          <a
            href={url}
            download={a.name}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ variant: 'default' }), 'w-full sm:w-auto')}
          >
            <DownloadIcon aria-hidden="true" />
            Baixar
          </a>
        )}
      </div>
    </MolduraArtefato>
  );
}
