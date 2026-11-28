import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: 'section' | 'div' | 'article';
}

export function Card({ as: Tag = 'section', className, ...props }: CardProps) {
  return (
    <Tag className={cx('rounded-xl border border-border bg-white p-6', className)} {...props} />
  );
}

export interface CardHeaderProps {
  titulo: ReactNode;
  descricao?: ReactNode;
  /** Ação à direita (botão, link, selo). */
  acao?: ReactNode;
  /** Nível do título, para manter a hierarquia da página. */
  nivel?: 2 | 3;
}

export function CardHeader({ titulo, descricao, acao, nivel = 2 }: CardHeaderProps) {
  const H = nivel === 2 ? 'h2' : 'h3';
  return (
    <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <H className="text-lg font-bold text-ink">{titulo}</H>
        {descricao && <p className="text-sm text-muted">{descricao}</p>}
      </div>
      {acao && <div className="flex shrink-0 items-center gap-2">{acao}</div>}
    </header>
  );
}
