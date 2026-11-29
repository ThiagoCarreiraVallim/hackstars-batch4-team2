import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OPCOES } from '@/lib/filtro-global/__fixtures__/opcoes';
import { sessaoDeClaims, sessaoSimulada } from '@/lib/sessao';

vi.mock('@/lib/acoes-demo', () => ({ trocarPapelDemo: vi.fn(), trocarUsuarioTeste: vi.fn() }));
vi.mock('@/lib/filtro-global/opcoes', () => ({ opcoesFiltroGlobal: async () => OPCOES }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/painel',
  useSearchParams: () => new URLSearchParams(),
}));
const { FiltroCarregando, FiltroDoTopo, TopoGestao } = await import('./topo-gestao');

const filtro = <span>filtro global</span>;

describe('TopoGestao', () => {
  it('sessão simulada mostra o filtro global e a troca de papel', () => {
    const html = renderToStaticMarkup(
      <TopoGestao sessao={sessaoSimulada('gestao_frota', {})} filtro={filtro} />,
    );
    expect(html).toContain('filtro global');
    expect(html).toContain('Papel (demo)');
    // #127: o seletor mostra só os 4 níveis
    for (const nivel of ['Operacional', 'Gestor de departamento', 'Gestor de frota', 'Diretoria'])
      expect(html).toContain(nivel);
    expect(html).not.toContain('Administrador de TI');
    expect(html).not.toContain('Financeiro');
    expect(html).not.toContain('Trocar usuário (teste)');
  });

  it('sessão real não mostra troca de papel nem de usuário de teste', () => {
    const html = renderToStaticMarkup(
      <TopoGestao sessao={sessaoDeClaims({ name: 'Ana', roles: ['diretoria'] })} filtro={filtro} />,
    );
    expect(html).not.toContain('Papel (demo)');
    expect(html).not.toMatch(/Trocar usuário|demo_/);
    expect(html).toContain('filtro global');
  });

  it('usuário demo_* no modo demonstração troca de usuário de teste', () => {
    const sessao = sessaoDeClaims({ username: 'demo_gestao_frota', roles: ['gestao_frota'] });
    const html = renderToStaticMarkup(<TopoGestao sessao={sessao} filtro={filtro} trocaTeste />);
    expect(html).toContain('Trocar usuário (teste)');
    expect(html).toContain('name="usuario"');
    for (const u of ['demo_condutor', 'demo_gestor_filial', 'demo_gestao_frota', 'demo_diretoria'])
      expect(html).toContain(`value="${u}"`);
    expect(html).toMatch(/value="demo_gestao_frota" selected/);
    expect(html).not.toContain('Papel (demo)');
    expect(html).not.toContain('type="password"');
  });
});

describe('filtro do topo', () => {
  it('carregando: botão desabilitado; carregado: resumo das opções da API', async () => {
    const carregando = renderToStaticMarkup(<FiltroCarregando />);
    expect(carregando).toContain('Carregando…');
    expect(carregando).toContain('disabled');
    expect(renderToStaticMarkup(await FiltroDoTopo())).toContain('Toda a frota');
  });
});
