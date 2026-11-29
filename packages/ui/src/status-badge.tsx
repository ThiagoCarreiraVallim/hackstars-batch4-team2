import type { ReactNode } from 'react';
import { Badge } from './components/ui/badge';

export type Tom = 'sucesso' | 'atencao' | 'critico' | 'info' | 'neutro' | 'ia';

/** Tom antigo → variante do `Badge` (ok, atencao, critico, info, neutro, ia). */
export const TOM_BADGE = {
  sucesso: 'ok',
  atencao: 'atencao',
  critico: 'critico',
  info: 'info',
  neutro: 'neutro',
  ia: 'ia',
} as const satisfies Record<Tom, string>;

/** Classe de texto por tom (KPI, timeline). */
export const TOM_TEXTO: Record<Tom, string> = {
  sucesso: 'text-ok',
  atencao: 'text-atencao',
  critico: 'text-critico',
  info: 'text-info',
  neutro: 'text-muted-foreground',
  ia: 'text-ia',
};

export interface StatusBadgeProps {
  tom?: Tom;
  children: ReactNode;
  className?: string;
}

/**
 * Selo de status sobre o `Badge` do shadcn. O texto é obrigatório: a cor nunca é a única
 * pista. Em código novo, `<Badge variant="ok">` dá no mesmo.
 */
export function StatusBadge({ tom = 'neutro', children, className }: StatusBadgeProps) {
  return (
    <Badge variant={TOM_BADGE[tom]} className={className}>
      {tom === 'ia' && <span aria-hidden="true">✦</span>}
      {children}
    </Badge>
  );
}
