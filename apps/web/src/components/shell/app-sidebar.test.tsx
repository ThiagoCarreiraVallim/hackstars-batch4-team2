import { SidebarProvider } from '@frota/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { menuGestao } from '@/lib/navegacao';
import { sessaoSimulada } from '@/lib/sessao';

let caminho = '/veiculos/QBX4F21';
vi.mock('next/navigation', () => ({ usePathname: () => caminho }));
vi.mock('@/lib/acoes-sessao', () => ({ sair: vi.fn() }));

const { AppSidebar, ICONES_MENU } = await import('./app-sidebar');

const usuario = { nome: 'Ana Ribeiro', papel: 'Gestão de frota · sessão simulada' };

function render(papel: string) {
  return renderToStaticMarkup(
    <SidebarProvider>
      <AppSidebar itens={menuGestao(sessaoSimulada(papel, {}))} usuario={usuario} />
    </SidebarProvider>,
  );
}

describe('AppSidebar', () => {
  it('mostra logos, seções, usuário e marca o item do caminho atual', () => {
    const html = render('gestao_frota');
    expect(html).toContain('alt="FrotAI"');
    expect(html).toContain('alt="Amazônia Máquinas"');
    expect(html).toContain('protótipo · dados simulados');
    expect(html).toContain('aria-label="Menu principal"');
    expect(html).toContain('Visão geral');
    expect(html).toContain('Operação');
    expect(html).toMatch(/<a(?=[^>]*href="\/veiculos")(?=[^>]*aria-current="page")/);
    expect(html).not.toMatch(/<a(?=[^>]*href="\/painel")(?=[^>]*aria-current)/);
    expect(html).toContain('data-collapsible');
    expect(html).toContain('Ana Ribeiro');
    expect(html).toContain('>AR<');
  });

  it('só mostra os itens que o papel pode ver', () => {
    caminho = '/painel';
    const html = render('diretoria');
    expect(html).toContain('href="/painel"');
    expect(html).not.toContain('href="/chamados"');
    expect(html).not.toContain('href="/usuarios"');
  });

  it('todo ícone do menu tem componente', () => {
    for (const item of menuGestao(sessaoSimulada('gestao_frota', {}))) {
      expect(ICONES_MENU[item.icone]).toBeTruthy();
    }
  });
});
