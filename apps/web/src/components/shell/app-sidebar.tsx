'use client';

// Sidebar da gestão em dois níveis (estilo Linear/Vercel, bloco sidebar-09 do shadcn): trilho
// fixo de ícones com as áreas e painel lateral com os sub-itens da área da rota atual. Recolher
// deixa só o trilho (cookie `sidebar_state`, lido no layout para o SSR não piscar); no celular,
// trilho e painel abrem juntos numa gaveta (Sheet). Os itens já vêm filtrados por permissão do
// servidor (menuGestao); a página ainda checa o escopo, esconder link não é autorização.
import {
  Button,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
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
  LandmarkIcon,
  LayoutDashboardIcon,
  LayoutGridIcon,
  MessageSquareWarningIcon,
  NetworkIcon,
  PanelLeftCloseIcon,
  PiggyBankIcon,
  ReceiptIcon,
  ScaleIcon,
  SettingsIcon,
  SparklesIcon,
  TargetIcon,
  TrophyIcon,
  TruckIcon,
  TvIcon,
  UsersIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useState, type ComponentProps, type KeyboardEvent } from 'react';
import type { ContadorMenu } from '@/lib/contadores-menu';
import { comFiltroGlobal, lerFiltroGlobal } from '@/lib/filtro-global/estado';
import {
  agruparMenu,
  areaAtiva,
  itemAtivo,
  type IconeMenu,
  type ItemMenuGestao,
  type SecaoMenu,
} from '@/lib/navegacao';
import { NavUser, type UsuarioNav } from './nav-user';

export const ICONES_MENU: Record<IconeMenu, LucideIcon> = {
  painel: LayoutDashboardIcon,
  gastos: WalletIcon,
  bloqueios: BanIcon,
  economia: PiggyBankIcon,
  veiculos: TruckIcon,
  cadastro: ClipboardListIcon,
  usuarios: UsersIcon,
  departamentos: NetworkIcon,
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
  assistente: SparklesIcon,
  dashboards: LayoutGridIcon,
};

export const ICONES_AREA: Record<SecaoMenu, LucideIcon> = {
  Painel: LayoutDashboardIcon,
  Gestão: TruckIcon,
  Resultados: TrophyIcon,
  Financeiro: LandmarkIcon,
  Configuração: SettingsIcon,
};

/** Badge visível: até 99, depois "99+". */
export function textoContador(total: number): string {
  return total > 99 ? '99+' : String(total);
}

/** Próximo item do trilho pelas setas, Home e End (circular); `null` = tecla não é nossa. */
export function proximoIndice(atual: number, total: number, tecla: string): number | null {
  if (total <= 0) return null;
  if (tecla === 'ArrowDown') return (atual + 1) % total;
  if (tecla === 'ArrowUp') return (atual - 1 + total) % total;
  if (tecla === 'Home') return 0;
  if (tecla === 'End') return total - 1;
  return null;
}

function navegarComTeclado(evento: KeyboardEvent<HTMLElement>) {
  const links = [...evento.currentTarget.querySelectorAll<HTMLAnchorElement>('a[data-trilho]')];
  const atual = links.indexOf(document.activeElement as HTMLAnchorElement);
  const proximo = proximoIndice(atual, links.length, evento.key);
  if (proximo === null || atual < 0) return;
  evento.preventDefault();
  links[proximo]?.focus();
}

export interface AppSidebarProps extends ComponentProps<typeof Sidebar> {
  itens: ItemMenuGestao[];
  usuario: UsuarioNav;
  /** Por href do item. */
  contadores?: Partial<Record<string, ContadorMenu>>;
}

export function AppSidebar({ itens, usuario, contadores = {}, ...props }: AppSidebarProps) {
  const caminho = usePathname() ?? '/';
  const filtro = lerFiltroGlobal(new URLSearchParams(useSearchParams()?.toString() ?? ''));
  const ativo = itemAtivo(caminho, itens);
  const grupos = agruparMenu(itens);
  const { isMobile, setOpen, setOpenMobile } = useSidebar();
  // No celular, tocar numa área só troca o painel da gaveta (sem navegar); vale até mudar a rota.
  const [escolhida, setEscolhida] = useState<{ area: SecaoMenu; caminho: string } | null>(null);
  const area =
    escolhida && escolhida.caminho === caminho ? escolhida.area : areaAtiva(caminho, itens);
  const grupo = grupos.find((g) => g.secao === area);
  const fecharNoCelular = () => {
    if (isMobile) setOpenMobile(false);
  };
  /** Links do menu levam o filtro global (empresa, unidade e setor) adiante. */
  const href = (h: string) => comFiltroGlobal(h, filtro);

  return (
    <Sidebar collapsible="icon" className="overflow-hidden" {...props}>
      <div className="flex h-full w-full flex-row">
        <Sidebar
          collapsible="none"
          aria-label="Áreas"
          className="w-(--sidebar-width-icon) shrink-0 border-r border-sidebar-border"
        >
          <SidebarHeader className="items-center p-2">
            <Link
              href={href('/painel')}
              onClick={fecharNoCelular}
              aria-label="FrotAI, ir para o painel"
              className="flex size-10 items-center justify-center rounded-lg bg-white p-1"
            >
              <Image
                src="/marca/frotai-icone.png"
                alt="FrotAI"
                width={150}
                height={76}
                priority
                className="h-auto w-full"
              />
            </Link>
          </SidebarHeader>
          <SidebarContent>
            <nav aria-label="Áreas do menu" onKeyDown={navegarComTeclado}>
              <SidebarGroup className="px-2">
                <SidebarGroupContent>
                  <SidebarMenu className="items-center gap-1.5">
                    {grupos.map((g) => {
                      const Icone = ICONES_AREA[g.secao];
                      const on = g.secao === area;
                      return (
                        <SidebarMenuItem key={g.secao}>
                          <SidebarMenuButton
                            asChild
                            isActive={on}
                            tooltip={{ children: g.secao, hidden: isMobile }}
                            className="size-11 justify-center p-0 md:size-10 data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-primary [&>svg]:size-5"
                          >
                            <Link
                              href={href(g.itens[0]!.href)}
                              data-trilho=""
                              aria-current={on ? 'true' : undefined}
                              onClick={(e) => {
                                if (!isMobile) return;
                                e.preventDefault();
                                setEscolhida({ area: g.secao, caminho });
                              }}
                            >
                              <Icone aria-hidden="true" />
                              <span className="sr-only">{g.secao}</span>
                            </Link>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </nav>
          </SidebarContent>
          <SidebarFooter className="items-center p-2">
            <NavUser usuario={usuario} compacto />
          </SidebarFooter>
        </Sidebar>

        <Sidebar
          collapsible="none"
          className="w-auto min-w-0 flex-1 group-data-[collapsible=icon]:hidden"
        >
          <SidebarHeader className="flex-row items-center justify-between gap-2 px-4 pt-4 pb-2">
            <h2 className="truncate text-base font-semibold text-sidebar-accent-foreground">
              {area ?? 'Menu'}
            </h2>
            {!isMobile && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setOpen(false)}
                aria-label="Recolher o painel do menu"
                className="size-9 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              >
                <PanelLeftCloseIcon aria-hidden="true" />
              </Button>
            )}
          </SidebarHeader>
          <SidebarContent>
            <nav aria-label="Menu principal">
              <SidebarGroup>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {(grupo?.itens ?? []).map((item) => {
                      const Icone = ICONES_MENU[item.icone];
                      const on = item.href === ativo;
                      const contador = contadores[item.href];
                      const comBadge = !!contador && contador.total > 0;
                      return (
                        <SidebarMenuItem key={item.href}>
                          <SidebarMenuButton
                            asChild
                            isActive={on}
                            className="h-11 data-[active=true]:shadow-[inset_3px_0_0_var(--sidebar-primary)] data-[active=true]:[&>svg]:text-sidebar-primary"
                          >
                            <Link
                              href={href(item.href)}
                              aria-current={on ? 'page' : undefined}
                              onClick={fecharNoCelular}
                            >
                              <Icone aria-hidden="true" />
                              <span>{item.rotulo}</span>
                              {comBadge && (
                                <span className="sr-only">
                                  , {contador.total} {contador.rotulo}
                                </span>
                              )}
                            </Link>
                          </SidebarMenuButton>
                          {comBadge && (
                            <SidebarMenuBadge
                              aria-hidden="true"
                              className="top-3! bg-sidebar-primary text-sidebar-primary-foreground peer-hover/menu-button:text-sidebar-primary-foreground peer-data-[active=true]/menu-button:text-sidebar-primary-foreground"
                            >
                              {textoContador(contador.total)}
                            </SidebarMenuBadge>
                          )}
                        </SidebarMenuItem>
                      );
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </nav>
          </SidebarContent>
          <SidebarFooter className="p-3">
            <span className="px-1 text-[11px] font-medium tracking-wide text-sidebar-foreground/80 uppercase">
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
          </SidebarFooter>
        </Sidebar>
      </div>
      <SidebarRail />
    </Sidebar>
  );
}
