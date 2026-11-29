import { SidebarInset, SidebarProvider } from '@frota/ui';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Suspense, type CSSProperties, type ReactNode } from 'react';
import { AtalhoAssistente } from '@/components/assistente/atalho-assistente';
import { AppSidebar } from '@/components/shell/app-sidebar';
import { SiteHeader } from '@/components/shell/site-header';
import { FiltroCarregando, FiltroDoTopo, TopoGestao } from '@/components/topo-gestao';
import { podeConversar } from '@/lib/assistente/repasse';
import { carregarContadoresMenu } from '@/lib/contadores-menu';
import { mostrarTrocaTeste } from '@/lib/demo';
import { menuGestao } from '@/lib/navegacao';
import { obterSessao } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

// Casca da gestão: trilho de ícones + painel lateral (recolhível; gaveta no celular) e
// cabeçalho com o filtro global de empresa, unidade e setor.
export default async function GestaoLayout({ children }: { children: ReactNode }) {
  const sessao = await obterSessao();
  if (!sessao) redirect('/conta');
  const [contadores, jar] = await Promise.all([carregarContadoresMenu(sessao), cookies()]);
  const itens = menuGestao(sessao);
  return (
    <SidebarProvider
      defaultOpen={jar.get('sidebar_state')?.value !== 'false'}
      style={
        {
          '--sidebar-width': 'calc(var(--spacing) * 69)',
          '--sidebar-width-icon': 'calc(var(--spacing) * 14)',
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
      {podeConversar(sessao) && <AtalhoAssistente />}
      <AppSidebar
        itens={itens}
        usuario={{ nome: sessao.nome, papel: sessao.papelRotulo }}
        contadores={contadores}
      />
      <SidebarInset className="min-w-0">
        <SiteHeader
          itens={itens}
          acoes={
            <TopoGestao
              sessao={sessao}
              filtro={
                <Suspense fallback={<FiltroCarregando />}>
                  <FiltroDoTopo />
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
