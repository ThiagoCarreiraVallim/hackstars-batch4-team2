import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

export interface PaginaCabecalhoProps {
  titulo: string;
  /** Escopo e atualidade do dado, ex.: "130 veículos · Prime há 2 h". */
  subtitulo?: ReactNode;
  /** Ações à direita (botões, selos). */
  acoes?: ReactNode;
  className?: string;
}

/** Título da página (28 px) com subtítulo e ações. Um por página (`<h1>`). */
export function PaginaCabecalho({ titulo, subtitulo, acoes, className }: PaginaCabecalhoProps) {
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-4', className)}>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-[28px] leading-tight font-bold tracking-tight text-ink">{titulo}</h1>
        {subtitulo && <p className="text-sm text-muted-foreground">{subtitulo}</p>}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </div>
  );
}
