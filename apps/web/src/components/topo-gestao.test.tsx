import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OPCOES } from '@/lib/filtro-global/__fixtures__/opcoes';
import { sessaoDeClaims, sessaoSimulada } from '@/lib/sessao';

vi.mock('@/lib/acoes-demo', () => ({ trocarPapelDemo: vi.fn(), trocarUsuarioTeste: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/painel',
  useSearchParams: () => new URLSearchParams(),
}));
const { TopoGestao } = await import('./topo-gestao');

describe('TopoGestao', () => {
  it('sessão simulada mostra o filtro global e a troca de papel', () => {
    const html = renderToStaticMarkup(
      <TopoGestao sessao={sessaoSimulada('gestao_frota', {})} opcoes={OPCOES} />,
    );
    expect(html).toContain('Toda a frota');
    expect(html).toContain('Papel (demo)');
    expect(html).toContain('Administrador de TI');
    expect(html).not.toContain('Trocar usuário (teste)');
  });

  it('sessão real não mostra troca de papel nem de usuário de teste', () => {
    const html = renderToStaticMarkup(
      <TopoGestao sessao={sessaoDeClaims({ name: 'Ana', roles: ['diretoria'] })} opcoes={OPCOES} />,
    );
    expect(html).not.toContain('Papel (demo)');
    expect(html).not.toMatch(/Trocar usuário|demo_/);
    expect(html).toContain('Toda a frota');
  });

  it('usuário demo_* no modo demonstração troca de usuário de teste', () => {
    const sessao = sessaoDeClaims({ username: 'demo_gestao_frota', roles: ['gestao_frota'] });
    const html = renderToStaticMarkup(<TopoGestao sessao={sessao} opcoes={OPCOES} trocaTeste />);
    expect(html).toContain('Trocar usuário (teste)');
    expect(html).toContain('name="usuario"');
    for (const u of ['demo_condutor', 'demo_gestor_filial', 'demo_gestao_frota', 'demo_diretoria'])
      expect(html).toContain(`value="${u}"`);
    expect(html).toMatch(/value="demo_gestao_frota" selected/);
    expect(html).not.toContain('Papel (demo)');
    expect(html).not.toContain('type="password"');
  });
});
