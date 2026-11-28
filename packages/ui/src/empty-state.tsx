import type { ReactNode } from 'react';

export interface EmptyStateProps {
  titulo: string;
  descricao?: ReactNode;
  acao?: ReactNode;
}

/** Estado vazio: diz o que falta e qual é o próximo passo. */
export function EmptyState({ titulo, descricao, acao }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-white px-6 py-10 text-center">
      <p className="text-base font-bold text-ink">{titulo}</p>
      {descricao && <p className="max-w-md text-sm text-muted">{descricao}</p>}
      {acao && <div className="mt-2">{acao}</div>}
    </div>
  );
}
