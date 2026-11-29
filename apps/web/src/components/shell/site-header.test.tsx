import { SidebarProvider } from '@frota/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ItemMenuGestao } from '@/lib/navegacao';

let caminho = '/painel';
vi.mock('next/navigation', () => ({ usePathname: () => caminho }));
const { SiteHeader } = await import('./site-header');

const itens: ItemMenuGestao[] = [
  { href: '/painel', rotulo: 'Painel', icone: 'painel', secao: 'Visão geral' },
  { href: '/veiculos', rotulo: 'Veículos', icone: 'veiculos', secao: 'Operação' },
];

const render = () =>
  renderToStaticMarkup(
    <SidebarProvider>
      <SiteHeader itens={itens} acoes={<span>ações</span>} />
    </SidebarProvider>,
  );

describe('SiteHeader', () => {
  it('tem o botão da sidebar, a trilha com a página atual e as ações', () => {
    const html = render();
    expect(html).toContain('data-sidebar="trigger"');
    expect(html).toContain('aria-label="Abrir ou fechar o menu"');
    expect(html).toContain('>FrotAI</a>');
    expect(html).toMatch(/aria-current="page"[^>]*>Painel</);
    expect(html).toContain('<span>ações</span>');
  });

  it('em página de detalhe, o item vira link e entra "Detalhe"', () => {
    caminho = '/veiculos/QBX4F21';
    const html = render();
    expect(html).toMatch(/href="\/veiculos"[^>]*>Veículos</);
    expect(html).toContain('Detalhe');
  });
});
