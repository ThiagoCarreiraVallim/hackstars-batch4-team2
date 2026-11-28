import type { ReactNode } from 'react';
import { cx } from './cx';
import type { Tom } from './status-badge';

const TOM_TEXTO: Record<Tom, string> = {
  sucesso: 'text-sucesso',
  atencao: 'text-atencao',
  critico: 'text-critico',
  info: 'text-info',
  neutro: 'text-muted',
  ia: 'text-ia',
};

export interface StatTileProps {
  rotulo: string;
  valor: ReactNode;
  /** Variação ou contexto, ex.: "↑ 6 pp vs. outubro". */
  variacao?: ReactNode;
  tom?: Tom;
  className?: string;
}

/** Indicador (KPI) com rótulo, valor e variação. */
export function StatTile({ rotulo, valor, variacao, tom = 'neutro', className }: StatTileProps) {
  return (
    <div
      className={cx('flex flex-col gap-1 rounded-xl border border-border bg-white p-4', className)}
    >
      <span className="text-sm font-semibold text-muted">{rotulo}</span>
      <span className="text-3xl font-bold tracking-tight text-ink">{valor}</span>
      {variacao && <span className={cx('text-sm font-semibold', TOM_TEXTO[tom])}>{variacao}</span>}
    </div>
  );
}
