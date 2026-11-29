import { cn } from './lib/utils';
import { LinkPadrao, type LinkComponent } from './link';

export interface AbaNavItem {
  id: string;
  rotulo: string;
  href: string;
}

export interface AbasNavProps {
  itens: AbaNavItem[];
  ativo: string;
  /** Nome acessível da navegação, ex.: "Seções da ficha". */
  rotulo: string;
  Link?: LinkComponent;
  className?: string;
}

/**
 * Abas por URL com o visual do `TabsList` do shadcn. Funcionam em Server Component, sem JS:
 * cada aba é um link e a ativa leva `aria-current="page"`. Para abas com estado no cliente,
 * use `Tabs`/`TabsList`/`TabsTrigger`.
 */
export function AbasNav({ itens, ativo, rotulo, Link = LinkPadrao, className }: AbasNavProps) {
  return (
    <nav
      aria-label={rotulo}
      className={cn(
        'flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-muted p-1 text-muted-foreground',
        className,
      )}
    >
      {itens.map((item) => {
        const on = item.id === ativo;
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={on ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-medium whitespace-nowrap transition',
              on ? 'bg-card text-foreground shadow-sm' : 'hover:text-foreground',
            )}
          >
            {item.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
