import type { ReactNode } from 'react';
import { cx } from './cx';
import { LinkPadrao, type LinkComponent } from './link';
import type { NavItem } from './app-shell';

export interface MobileShellProps {
  titulo: ReactNode;
  /** Conteúdo à direita da barra superior (ex.: selo de simulado, sem sinal). */
  extra?: ReactNode;
  nav?: NavItem[];
  ativo?: string;
  Link?: LinkComponent;
  children: ReactNode;
}

/** Shell do PWA /campo: barra superior, conteúdo em uma coluna e navegação inferior. */
export function MobileShell({
  titulo,
  extra,
  nav = [],
  ativo,
  Link = LinkPadrao,
  children,
}: MobileShellProps) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-background">
      <header className="sticky top-0 z-10 flex min-h-14 items-center justify-between gap-2 bg-primary px-4 text-white">
        <span className="font-bold">{titulo}</span>
        {extra}
      </header>
      <main className={cx('flex flex-1 flex-col gap-4 p-4', nav.length > 0 && 'pb-24')}>
        {children}
      </main>
      {nav.length > 0 && (
        <nav
          aria-label="Navegação do campo"
          className="fixed inset-x-0 bottom-0 z-10 mx-auto grid max-w-md border-t border-border bg-white"
          style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}
        >
          {nav.map((item) => {
            const on = item.href === ativo;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={on ? 'page' : undefined}
                className={cx(
                  'flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold',
                  on ? 'text-primary' : 'text-muted',
                )}
              >
                {item.icone && (
                  <span aria-hidden="true" className="text-lg leading-none">
                    {item.icone}
                  </span>
                )}
                {item.rotulo}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
