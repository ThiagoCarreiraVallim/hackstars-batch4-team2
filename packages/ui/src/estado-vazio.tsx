import { InboxIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './lib/utils';

export interface EstadoVazioProps {
  titulo: string;
  descricao?: ReactNode;
  acao?: ReactNode;
  /** Ícone decorativo; padrão: caixa vazia. */
  icone?: ReactNode;
  className?: string;
}

/** Estado vazio: diz o que falta e qual é o próximo passo. */
export function EstadoVazio({ titulo, descricao, acao, icone, className }: EstadoVazioProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-2 rounded-xl border border-dashed bg-card px-6 py-10 text-center',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="mb-1 flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-5"
      >
        {icone ?? <InboxIcon />}
      </span>
      <p className="text-base font-semibold text-ink">{titulo}</p>
      {descricao && <p className="max-w-md text-sm text-muted-foreground">{descricao}</p>}
      {acao && <div className="mt-2">{acao}</div>}
    </div>
  );
}
