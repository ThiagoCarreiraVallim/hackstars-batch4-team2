import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from './lib/utils';

export interface SecaoProps extends HTMLAttributes<HTMLElement> {
  as?: 'section' | 'div' | 'article';
}

/**
 * Bloco de conteúdo com o visual do `Card` do shadcn (borda, raio 16 px, sombra leve), mas
 * como `<section>` e com padding único. Serve às telas antigas; em tela nova prefira
 * `Card` + `CardHeader`/`CardTitle`/`CardContent`.
 */
export function Secao({ as: Tag = 'section', className, ...props }: SecaoProps) {
  return (
    <Tag
      data-slot="card"
      className={cn('rounded-xl border bg-card p-6 text-card-foreground shadow-xs', className)}
      {...props}
    />
  );
}

export interface SecaoCabecalhoProps {
  titulo: ReactNode;
  descricao?: ReactNode;
  /** Ação à direita (botão, link, selo). */
  acao?: ReactNode;
  /** Nível do título, para manter a hierarquia da página. */
  nivel?: 2 | 3;
}

export function SecaoCabecalho({ titulo, descricao, acao, nivel = 2 }: SecaoCabecalhoProps) {
  const H = nivel === 2 ? 'h2' : 'h3';
  return (
    <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <H className="text-lg font-semibold text-ink">{titulo}</H>
        {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
      </div>
      {acao && <div className="flex shrink-0 items-center gap-2">{acao}</div>}
    </header>
  );
}
