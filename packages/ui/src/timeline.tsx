import type { ReactNode } from 'react';
import { cx } from './cx';
import type { Tom } from './status-badge';

const TOM_PONTO: Record<Tom, string> = {
  sucesso: 'bg-sucesso',
  atencao: 'bg-atencao',
  critico: 'bg-critico',
  info: 'bg-info',
  neutro: 'bg-primary',
  ia: 'bg-ia',
};

export interface TimelineItem {
  id: string;
  quando: string;
  titulo: ReactNode;
  /** Funcionalidade ou tipo, ex.: "F03" ou "Prime". */
  tipo?: ReactNode;
  detalhe?: ReactNode;
  /** Rodapé: origem do dado, posse etc. */
  rodape?: ReactNode;
  tom?: Tom;
}

export interface TimelineProps {
  itens: TimelineItem[];
  rotulo: string;
  vazio?: ReactNode;
}

/** Linha do tempo vertical (lista ordenada). */
export function Timeline({ itens, rotulo, vazio = 'Nenhum evento no período.' }: TimelineProps) {
  if (itens.length === 0) return <p className="text-sm text-muted-foreground">{vazio}</p>;
  return (
    <ol aria-label={rotulo} className="flex flex-col">
      {itens.map((item) => (
        <li key={item.id} className="grid grid-cols-[96px_16px_1fr] gap-3 pb-4">
          <span className="text-sm font-semibold text-muted-foreground tabular-nums">
            {item.quando}
          </span>
          <span
            aria-hidden="true"
            className={cx('mt-1 size-3 rounded-full', TOM_PONTO[item.tom ?? 'neutro'])}
          />
          <div className="flex min-w-0 flex-col gap-1 border-b border-border pb-3">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-semibold text-ink">{item.titulo}</span>
              {item.tipo && (
                <span className="text-xs font-semibold text-muted-foreground">{item.tipo}</span>
              )}
            </div>
            {item.detalhe && <p className="text-sm text-foreground">{item.detalhe}</p>}
            {item.rodape && (
              <div className="flex flex-wrap items-center gap-2 text-xs">{item.rodape}</div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
