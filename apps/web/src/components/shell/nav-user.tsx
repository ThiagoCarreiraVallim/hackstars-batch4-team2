'use client';

import {
  Avatar,
  AvatarFallback,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  cn,
  useSidebar,
} from '@frota/ui';
import { EllipsisVerticalIcon, LogOutIcon, UserRoundIcon } from 'lucide-react';
import Link from 'next/link';
import { useTransition } from 'react';
import { sair } from '@/lib/acoes-sessao';

export interface UsuarioNav {
  nome: string;
  /** Papel por extenso, ex.: "Gestão de frota · sessão simulada". */
  papel: string;
}

/** Iniciais para o avatar: primeira e última palavra do nome. */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '?';
  const primeira = partes[0]!.charAt(0);
  const ultima = partes.length > 1 ? partes[partes.length - 1]!.charAt(0) : '';
  return (primeira + ultima).toUpperCase();
}

function Identidade({ usuario }: { usuario: UsuarioNav }) {
  return (
    <>
      <Avatar className="size-8 rounded-lg">
        <AvatarFallback className="rounded-lg bg-sidebar-primary font-semibold text-sidebar-primary-foreground">
          {iniciais(usuario.nome)}
        </AvatarFallback>
      </Avatar>
      <span className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{usuario.nome}</span>
        <span className="truncate text-xs opacity-70">{usuario.papel}</span>
      </span>
    </>
  );
}

/**
 * Rodapé da sidebar: nome e papel de quem está logado, com Minha conta e Sair. `compacto` (pé
 * do trilho de ícones) mostra só o avatar; nome e papel ficam no menu.
 */
export function NavUser({
  usuario,
  compacto = false,
}: {
  usuario: UsuarioNav;
  compacto?: boolean;
}) {
  const { isMobile } = useSidebar();
  const [saindo, iniciar] = useTransition();
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              aria-label={`Conta de ${usuario.nome}`}
              className={cn(
                'data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground',
                compacto && 'size-11 justify-center p-0 md:size-10',
              )}
            >
              {compacto ? (
                <Avatar className="size-8 rounded-lg">
                  <AvatarFallback className="rounded-lg bg-sidebar-primary font-semibold text-sidebar-primary-foreground">
                    {iniciais(usuario.nome)}
                  </AvatarFallback>
                </Avatar>
              ) : (
                <>
                  <Identidade usuario={usuario} />
                  <EllipsisVerticalIcon aria-hidden="true" className="ml-auto size-4" />
                </>
              )}
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile && !compacto ? 'bottom' : 'right'}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="flex items-center gap-2 p-1.5 font-normal">
              <Identidade usuario={usuario} />
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild className="min-h-11">
                <Link href="/conta">
                  <UserRoundIcon aria-hidden="true" />
                  Minha conta
                </Link>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="min-h-11"
              disabled={saindo}
              onSelect={() => iniciar(() => sair())}
            >
              <LogOutIcon aria-hidden="true" />
              Sair
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
