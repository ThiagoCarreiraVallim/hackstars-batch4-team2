'use client';

// Shells com o item ativo do menu pelo caminho atual (usePathname). O conteúdo do topo vem
// pronto do servidor (Server Component), então nada de sessão passa pelo cliente aqui.
import { AppShell, MobileShell, type LinkComponent, type NavItem } from '@frota/ui';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { itemAtivo } from '@/lib/navegacao';

const NextLink = Link as LinkComponent;

export function ShellGestao({
  nav,
  topo,
  children,
}: {
  nav: NavItem[];
  topo: ReactNode;
  children: ReactNode;
}) {
  const caminho = usePathname() ?? '/';
  return (
    <AppShell nav={nav} ativo={itemAtivo(caminho, nav)} topo={topo} Link={NextLink}>
      {children}
    </AppShell>
  );
}

export function ShellCampo({
  nav,
  extra,
  children,
}: {
  nav: NavItem[];
  extra?: ReactNode;
  children: ReactNode;
}) {
  const caminho = usePathname() ?? '/campo';
  return (
    <MobileShell
      titulo="Frota 360"
      extra={extra}
      nav={nav}
      ativo={itemAtivo(caminho, nav)}
      Link={NextLink}
    >
      {children}
    </MobileShell>
  );
}
