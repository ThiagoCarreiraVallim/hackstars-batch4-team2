// Paginação das abas de correção: "← Anteriores · Página X de Y · Próximas →" (links).
import { buttonVariants, cn } from '@frota/ui';
import Link from 'next/link';

export function Paginacao({
  pagina,
  total,
  porPagina,
  href,
}: {
  pagina: number;
  total: number;
  porPagina: number;
  href: (pagina: number) => string;
}) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  if (paginas <= 1) return null;
  const botao = buttonVariants({ variant: 'outline' });
  return (
    <nav aria-label="Paginação" className="flex items-center justify-between gap-3 text-sm">
      {pagina > 1 ? (
        <Link href={href(pagina - 1)} className={botao}>
          ← Anteriores
        </Link>
      ) : (
        <span className={cn(botao, 'pointer-events-none opacity-50')}>← Anteriores</span>
      )}
      <span className="tabular-nums">
        Página {pagina} de {paginas}
      </span>
      {pagina < paginas ? (
        <Link href={href(pagina + 1)} className={botao}>
          Próximas →
        </Link>
      ) : (
        <span className={cn(botao, 'pointer-events-none opacity-50')}>Próximas →</span>
      )}
    </nav>
  );
}
