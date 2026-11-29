import { SidebarProvider } from '@frota/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { agruparMenu, menuGestao } from '@/lib/navegacao';
import { sessaoSimulada } from '@/lib/sessao';

let caminho = '/veiculos/QBX4F21';
let query = '';
vi.mock('next/navigation', () => ({
  usePathname: () => caminho,
  useSearchParams: () => new URLSearchParams(query),
}));
vi.mock('@/lib/acoes-sessao', () => ({ sair: vi.fn() }));

const { AppSidebar, ICONES_AREA, ICONES_MENU, proximoIndice, textoContador } =
  await import('./app-sidebar');

const usuario = { nome: 'Ana Ribeiro', papel: 'Gestão de frota · sessão simulada' };

function render(
  papel: string,
  props: { contadores?: Record<string, { total: number; rotulo: string }> } = {},
  aberto = true,
) {
  return renderToStaticMarkup(
    <SidebarProvider defaultOpen={aberto}>
      <AppSidebar itens={menuGestao(sessaoSimulada(papel, {}))} usuario={usuario} {...props} />
    </SidebarProvider>,
  );
}

/** Links do trilho (áreas). */
const trilho = (html: string) =>
  [
    ...html.matchAll(/<a[^>]*data-trilho=""[^>]*>[\s\S]*?<span class="sr-only">([^<]+)<\/span>/g),
  ].map((m) => m[1]);

describe('AppSidebar', () => {
  it('trilho com logo, áreas, usuário; painel com os itens da área da rota', () => {
    caminho = '/veiculos/QBX4F21';
    query = '';
    const html = render('gestao_frota');
    expect(html).toContain('alt="FrotAI"');
    expect(html).toContain('alt="Amazônia Máquinas"');
    expect(html).not.toContain('dados simulados');
    expect(html).toContain('aria-label="Áreas do menu"');
    expect(html).toContain('aria-label="Menu principal"');
    expect(trilho(html)).toEqual(['Painel', 'Gestão', 'Resultados', 'Financeiro', 'Configuração']);
    // área ativa no trilho e o título do painel
    expect(html).toMatch(
      /<a(?=[^>]*data-trilho)(?=[^>]*aria-current="true")[^>]*href="\/veiculos"/,
    );
    expect(html).toContain('>Gestão</h2>');
    // painel: só os itens da área, item da rota com aria-current="page"
    expect(html).toMatch(/<a(?=[^>]*href="\/veiculos")(?=[^>]*aria-current="page")/);
    expect(html).toContain('href="/chamados"');
    expect(html).not.toContain('href="/fechamento"');
    expect(html).toContain('data-collapsible');
    expect(html).toContain('aria-label="Conta de Ana Ribeiro"');
    expect(html).toContain('>AR<');
  });

  it('área sem item visível para o perfil não aparece no trilho', () => {
    caminho = '/painel';
    const html = render('diretoria');
    expect(trilho(html)).not.toContain('Configuração');
    expect(trilho(html)).toEqual(
      agruparMenu(menuGestao(sessaoSimulada('diretoria', {}))).map((g) => g.secao),
    );
    expect(html).toContain('href="/painel"');
    expect(html).not.toContain('href="/chamados"');
    expect(html).not.toContain('href="/usuarios"');
    // gestor de departamento: sem Configuração (usuários, integrações e regras são do gestor de frota)
    const gestor = trilho(render('gestor_filial'));
    expect(gestor).toContain('Gestão');
    expect(gestor).not.toContain('Configuração');
  });

  it('links do menu levam o filtro global da URL (e nada mais)', () => {
    caminho = '/painel';
    const E1 = 'e1000000-0000-4000-8000-000000000001';
    query = `empresa=${E1}&periodo=3m`;
    const html = render('gestao_frota');
    expect(html).toContain(`href="/gastos/total?empresa=${E1}"`);
    expect(html).toContain(`href="/painel/economia?empresa=${E1}"`);
    expect(html).not.toContain('periodo=3m');
    query = '';
  });

  it('badge do contador só com dado; texto para leitor de tela', () => {
    caminho = '/chamados';
    const html = render('gestao_frota', {
      contadores: { '/chamados': { total: 120, rotulo: 'chamados novos' } },
    });
    expect(html).toContain('data-sidebar="menu-badge"');
    expect(html).toContain('>99+<');
    expect(html).toContain(', 120 chamados novos');
    const sem = render('gestao_frota', { contadores: { '/chamados': { total: 0, rotulo: 'x' } } });
    expect(sem).not.toContain('data-sidebar="menu-badge"');
    expect(textoContador(7)).toBe('7');
  });

  it('recolhido: o painel some e fica só o trilho', () => {
    caminho = '/painel';
    const html = render('gestao_frota', {}, false);
    expect(html).toContain('data-state="collapsed"');
    expect(html).toContain('group-data-[collapsible=icon]:hidden');
  });

  it('setas, Home e End no trilho (circular)', () => {
    expect(proximoIndice(0, 5, 'ArrowDown')).toBe(1);
    expect(proximoIndice(4, 5, 'ArrowDown')).toBe(0);
    expect(proximoIndice(0, 5, 'ArrowUp')).toBe(4);
    expect(proximoIndice(2, 5, 'Home')).toBe(0);
    expect(proximoIndice(2, 5, 'End')).toBe(4);
    expect(proximoIndice(2, 5, 'Tab')).toBeNull();
    expect(proximoIndice(0, 0, 'ArrowDown')).toBeNull();
  });

  it('todo ícone do menu e de área tem componente', () => {
    for (const item of menuGestao(sessaoSimulada('gestao_frota', {}))) {
      expect(ICONES_MENU[item.icone]).toBeTruthy();
      expect(ICONES_AREA[item.secao]).toBeTruthy();
    }
  });
});
