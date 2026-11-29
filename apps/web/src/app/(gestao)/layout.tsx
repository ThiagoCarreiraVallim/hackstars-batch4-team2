import { SidebarInset, SidebarProvider } from '@frota/ui';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Suspense, type CSSProperties, type ReactNode } from 'react';
import { AppSidebar } from '@/components/shell/app-sidebar';
import { SiteHeader } from '@/components/shell/site-header';
import { FilialDoTopo, SeloFilial, TopoGestao } from '@/components/topo-gestao';
import { mostrarTrocaTeste } from '@/lib/demo';
import { menuGestao } from '@/lib/navegacao';
import { obterSessao } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

// Casca do dashboard-01 do shadcn: sidebar recolhível (gaveta no celular) + cabeçalho.
export default async function GestaoLayout({ children }: { children: ReactNode }) {
  const sessao = await obterSessao();
  if (!sessao) redirect('/conta');
  const jar = await cookies();
  const itens = menuGestao(sessao);
  return (
    <SidebarProvider
      defaultOpen={jar.get('sidebar_state')?.value !== 'false'}
      style={
        {
          '--sidebar-width': 'calc(var(--spacing) * 68)',
          '--header-height': 'calc(var(--spacing) * 16)',
        } as CSSProperties
      }
    >
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Pular para o conteúdo
      </a>
      <AppSidebar itens={itens} usuario={{ nome: sessao.nome, papel: sessao.papelRotulo }} />
      <SidebarInset className="min-w-0">
        <SiteHeader
          itens={itens}
          acoes={
            <TopoGestao
              sessao={sessao}
              filial={
                <Suspense fallback={<SeloFilial resumo={null} />}>
                  <FilialDoTopo sessao={sessao} />
                </Suspense>
              }
              trocaTeste={mostrarTrocaTeste(sessao)}
            />
          }
        />
        <main
          id="conteudo"
          className="@container/main flex flex-1 flex-col px-4 py-5 lg:px-8 lg:py-8"
        >
          <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6">{children}</div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
