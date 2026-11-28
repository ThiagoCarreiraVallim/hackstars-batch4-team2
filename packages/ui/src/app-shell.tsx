import type { ReactNode } from 'react';
import { AvisoSimulado } from './aviso-simulado';
import { cx } from './cx';
import { LinkPadrao, type LinkComponent } from './link';

export interface NavItem {
  href: string;
  rotulo: string;
  /** Ícone decorativo (texto/emoji ou SVG); o rótulo é o nome acessível. */
  icone?: ReactNode;
}

export interface AppShellProps {
  nav: NavItem[];
  /** href ativo (o item cujo href é prefixo do caminho atual). */
  ativo?: string;
  /** Conteúdo à direita do topo: filial, usuário, sair. */
  topo?: ReactNode;
  simulado?: boolean;
  Link?: LinkComponent;
  children: ReactNode;
}

/** Shell da gestão (desktop): menu lateral índigo de 264 px + topo. */
export function AppShell({
  nav,
  ativo,
  topo,
  simulado = true,
  Link = LinkPadrao,
  children,
}: AppShellProps) {
  return (
    <div className="flex min-h-dvh bg-background">
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-lg bg-accent px-4 py-2 font-semibold text-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Pular para o conteúdo
      </a>
      <aside className="sticky top-0 hidden h-dvh w-66 shrink-0 flex-col gap-6 bg-ink px-4 py-6 text-white lg:flex">
        <div className="flex flex-col gap-1 px-3">
          <span className="text-xl font-bold">Frota 360</span>
          <span className="text-xs text-white/80">Amazônia Máquinas</span>
          {simulado && <AvisoSimulado className="mt-2" />}
        </div>
        <nav aria-label="Menu principal" className="flex flex-col gap-1">
          {nav.map((item) => {
            const on = item.href === ativo;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={on ? 'page' : undefined}
                className={cx(
                  'flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-semibold transition',
                  on
                    ? 'bg-primary text-white'
                    : 'text-white/85 hover:bg-primary/60 hover:text-white',
                )}
              >
                {item.icone && (
                  <span aria-hidden="true" className="w-5 text-center">
                    {item.icone}
                  </span>
                )}
                {item.rotulo}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex min-h-16 items-center justify-between gap-4 border-b border-border bg-white px-6">
          <span className="font-bold text-ink lg:hidden">Frota 360</span>
          <div className="ml-auto flex flex-wrap items-center gap-3">{topo}</div>
        </header>
        <nav
          aria-label="Menu principal (compacto)"
          className="flex gap-1 overflow-x-auto border-b border-border bg-white px-4 lg:hidden"
        >
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.href === ativo ? 'page' : undefined}
              className={cx(
                'inline-flex min-h-11 items-center px-3 text-sm font-semibold whitespace-nowrap',
                item.href === ativo ? 'text-primary' : 'text-muted',
              )}
            >
              {item.rotulo}
            </Link>
          ))}
        </nav>
        <main id="conteudo" className="flex flex-1 flex-col gap-6 p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}

export interface PageHeaderProps {
  titulo: string;
  subtitulo?: ReactNode;
  acoes?: ReactNode;
}

/** Título da página com subtítulo (escopo e atualidade) e ações. */
export function PageHeader({ titulo, subtitulo, acoes }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight text-ink">{titulo}</h1>
        {subtitulo && <p className="text-muted">{subtitulo}</p>}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </div>
  );
}
