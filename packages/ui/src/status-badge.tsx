import type { ReactNode } from 'react';
import { cx } from './cx';

export type Tom = 'sucesso' | 'atencao' | 'critico' | 'info' | 'neutro' | 'ia';

export const TOM_CLASSES: Record<Tom, string> = {
  sucesso: 'bg-sucesso-suave text-sucesso',
  atencao: 'bg-atencao-suave text-atencao',
  critico: 'bg-critico-suave text-critico',
  info: 'bg-info-suave text-info',
  neutro: 'bg-background text-muted',
  ia: 'border border-dashed border-ia bg-white text-ia',
};

export interface StatusBadgeProps {
  tom?: Tom;
  children: ReactNode;
  className?: string;
}

/** Selo de status. O texto é obrigatório: a cor nunca é a única pista. */
export function StatusBadge({ tom = 'neutro', children, className }: StatusBadgeProps) {
  return (
    <span
      className={cx(
        'inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap',
        TOM_CLASSES[tom],
        className,
      )}
    >
      {tom === 'ia' && <span aria-hidden="true">✦</span>}
      {children}
    </span>
  );
}
