'use client';

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Separator,
  SidebarTrigger,
} from '@frota/ui';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { itemAtivo, tituloDaPagina, type ItemMenuGestao } from '@/lib/navegacao';

export interface SiteHeaderProps {
  itens: ItemMenuGestao[];
  /** Ações à direita (filial, troca de papel da demo…), prontas do servidor. */
  acoes?: ReactNode;
}

/** Cabeçalho da gestão: botão da sidebar, trilha (FrotAI › página) e ações. */
export function SiteHeader({ itens, acoes }: SiteHeaderProps) {
  const caminho = usePathname() ?? '/';
  const ativo = itemAtivo(caminho, itens);
  const titulo = tituloDaPagina(caminho, itens);
  /** href do item pai quando a página é um detalhe (ex.: /veiculos/QBX4F21). */
  const pai = ativo && caminho !== ativo ? ativo : null;

  return (
    <header className="sticky top-0 z-20 flex h-(--header-height) shrink-0 items-center gap-2 border-b bg-background/95 backdrop-blur transition-[width,height] ease-linear">
      <div className="flex w-full items-center gap-1 px-3 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1 size-11 md:size-9" aria-label="Abrir ou fechar o menu" />
        <Separator orientation="vertical" className="mx-2 data-[orientation=vertical]:h-5" />
        <Breadcrumb className="min-w-0">
          <BreadcrumbList className="flex-nowrap">
            <BreadcrumbItem className="hidden md:inline-flex">
              <BreadcrumbLink asChild>
                <Link href="/painel">FrotAI</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="hidden md:block" />
            {pai ? (
              <>
                <BreadcrumbItem className="min-w-0">
                  <BreadcrumbLink asChild>
                    <Link href={pai} className="truncate">
                      {titulo}
                    </Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>Detalhe</BreadcrumbPage>
                </BreadcrumbItem>
              </>
            ) : (
              <BreadcrumbItem className="min-w-0">
                <BreadcrumbPage className="truncate font-semibold">{titulo}</BreadcrumbPage>
              </BreadcrumbItem>
            )}
          </BreadcrumbList>
        </Breadcrumb>
        {acoes && <div className="ml-auto flex items-center gap-2">{acoes}</div>}
      </div>
    </header>
  );
}
