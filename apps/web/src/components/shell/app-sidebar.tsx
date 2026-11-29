'use client';

// Sidebar da gestão (bloco dashboard-01 do shadcn): recolhível em ícones no desktop e gaveta
// (Sheet) no celular. Os itens já vêm filtrados por permissão do servidor (menuGestao); a
// página ainda checa o escopo, esconder link não é autorização.
import {
  AvisoSimulado,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@frota/ui';
import {
  ArrowLeftRightIcon,
  BanIcon,
  BriefcaseBusinessIcon,
  ClipboardListIcon,
  Columns2Icon,
  FileBarChartIcon,
  FuelIcon,
  LayoutDashboardIcon,
  MessageSquareWarningIcon,
  ReceiptIcon,
  ScaleIcon,
  SettingsIcon,
  TargetIcon,
  TruckIcon,
  TvIcon,
  UsersIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ComponentProps } from 'react';
import { agruparMenu, itemAtivo, type IconeMenu, type ItemMenuGestao } from '@/lib/navegacao';
import { NavUser, type UsuarioNav } from './nav-user';

export const ICONES_MENU: Record<IconeMenu, LucideIcon> = {
  painel: LayoutDashboardIcon,
  gastos: WalletIcon,
  bloqueios: BanIcon,
  veiculos: TruckIcon,
  cadastro: ClipboardListIcon,
  usuarios: UsersIcon,
  integracoes: ArrowLeftRightIcon,
  'precos-rede': FuelIcon,
  fechamento: ReceiptIcon,
  conciliacao: ScaleIcon,
  chamados: MessageSquareWarningIcon,
  'antes-depois': Columns2Icon,
  telao: TvIcon,
  relatorios: FileBarChartIcon,
  configuracoes: SettingsIcon,
  metas: TargetIcon,
  diretoria: BriefcaseBusinessIcon,
};

export interface AppSidebarProps extends ComponentProps<typeof Sidebar> {
  itens: ItemMenuGestao[];
  usuario: UsuarioNav;
  /** Mostra o selo de dados simulados no topo. */
  simulado?: boolean;
}

export function AppSidebar({ itens, usuario, simulado = true, ...props }: AppSidebarProps) {
  const caminho = usePathname() ?? '/';
  const ativo = itemAtivo(caminho, itens);
  const { isMobile, setOpenMobile } = useSidebar();
  const fecharNoCelular = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="gap-3 p-3">
        <Link
          href="/painel"
          onClick={fecharNoCelular}
          aria-label="FrotAI, ir para o painel"
          className="flex items-center justify-center rounded-xl bg-white p-2 group-data-[collapsible=icon]:p-1"
        >
          <Image
            src="/marca/frotai-logo.png"
            alt="FrotAI"
            width={360}
            height={264}
            priority
            className="h-16 w-auto group-data-[collapsible=icon]:hidden"
          />
          <Image
            src="/marca/frotai-icone.png"
            alt=""
            width={150}
            height={76}
            className="hidden h-auto w-full group-data-[collapsible=icon]:block"
          />
        </Link>
        <div className="flex flex-col gap-1.5 group-data-[collapsible=icon]:hidden">
          <span className="px-1 text-[11px] font-medium tracking-wide text-sidebar-foreground/70 uppercase">
            Cliente
          </span>
          <span className="flex items-center rounded-lg bg-white px-3 py-1.5">
            <Image
              src="/marca/cliente-amazonia.png"
              alt="Amazônia Máquinas"
              width={320}
              height={87}
              className="h-7 w-auto"
            />
          </span>
          {simulado && <AvisoSimulado className="mt-1" />}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Menu principal">
          {agruparMenu(itens).map((grupo) => (
            <SidebarGroup key={grupo.secao}>
              <SidebarGroupLabel className="text-sidebar-foreground/60">
                {grupo.secao}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {grupo.itens.map((item) => {
                    const Icone = ICONES_MENU[item.icone];
                    const on = item.href === ativo;
                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton
                          asChild
                          isActive={on}
                          tooltip={item.rotulo}
                          className="h-11 data-[active=true]:shadow-[inset_3px_0_0_var(--sidebar-primary)] data-[active=true]:[&>svg]:text-sidebar-primary"
                        >
                          <Link
                            href={item.href}
                            aria-current={on ? 'page' : undefined}
                            onClick={fecharNoCelular}
                          >
                            <Icone aria-hidden="true" />
                            <span>{item.rotulo}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
      <SidebarFooter>
        <NavUser usuario={usuario} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
