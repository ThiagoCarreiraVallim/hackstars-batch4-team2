'use client';

// Shell do /campo com o item ativo da navegação inferior pelo caminho atual (usePathname).
// A gestão usa a casca do dashboard (components/shell: AppSidebar + SiteHeader).
import { MobileShell, type LinkComponent, type NavItem } from '@frota/ui';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { itemAtivo } from '@/lib/navegacao';

const NextLink = Link as LinkComponent;

function MarcaCampo() {
  return (
    <span className="flex items-center gap-2">
      <span className="flex h-8 items-center rounded-md bg-white px-1.5">
        <Image
          src="/marca/frotai-icone.png"
          alt=""
          width={150}
          height={76}
          className="h-6 w-auto"
        />
      </span>
      <span className="font-bold text-white">FrotAI</span>
    </span>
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
      titulo={<MarcaCampo />}
      extra={extra}
      nav={nav}
      ativo={itemAtivo(caminho, nav)}
      Link={NextLink}
    >
      {children}
    </MobileShell>
  );
}
