import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { sessaoDeClaims, sessaoSimulada } from '@/lib/sessao';

vi.mock('@/lib/acoes-demo', () => ({ trocarPapelDemo: vi.fn(), trocarUsuarioTeste: vi.fn() }));
const filiais = vi.fn();
vi.mock('@/lib/operacao-api/cliente', () => ({ obterOperacaoApi: () => ({ filiais }) }));
const { FilialDoTopo, SeloFilial, TopoGestao } = await import('./topo-gestao');

const todas = <SeloFilial resumo={{ tipo: 'ok', rotulo: 'Todas (20)' }} />;

describe('TopoGestao', () => {
  it('sessão simulada mostra o selo e a troca de papel', () => {
    const html = renderToStaticMarkup(
      <TopoGestao sessao={sessaoSimulada('gestao_frota', {})} filial={todas} />,
    );
    expect(html).toContain('Todas (20)');
    expect(html).toContain('Papel (demo)');
    expect(html).toContain('Administrador de TI');
    expect(html).not.toContain('Trocar usuário (teste)');
  });

  it('sessão real não mostra troca de papel nem de usuário de teste', () => {
    const html = renderToStaticMarkup(
      <TopoGestao sessao={sessaoDeClaims({ name: 'Ana', roles: ['diretoria'] })} filial={todas} />,
    );
    expect(html).not.toContain('Papel (demo)');
    expect(html).not.toMatch(/Trocar usuário|demo_/);
    expect(html).toContain('Todas (20)');
  });

  it('usuário demo_* no modo demonstração troca de usuário de teste', () => {
    const sessao = sessaoDeClaims({ username: 'demo_gestao_frota', roles: ['gestao_frota'] });
    const html = renderToStaticMarkup(<TopoGestao sessao={sessao} filial={todas} trocaTeste />);
    expect(html).toContain('Trocar usuário (teste)');
    expect(html).toContain('name="usuario"');
    for (const u of ['demo_condutor', 'demo_gestor_filial', 'demo_gestao_frota', 'demo_diretoria'])
      expect(html).toContain(`value="${u}"`);
    expect(html).toMatch(/value="demo_gestao_frota" selected/);
    expect(html).not.toContain('Papel (demo)');
    expect(html).not.toContain('type="password"');
  });
});

describe('SeloFilial', () => {
  it('carregando, nenhuma e indisponível', () => {
    expect(renderToStaticMarkup(<SeloFilial resumo={null} />)).toContain('Carregando filiais');
    expect(renderToStaticMarkup(<SeloFilial resumo={{ tipo: 'nenhuma' }} />)).toContain(
      'nenhuma na sua área',
    );
    const erro = renderToStaticMarkup(<SeloFilial resumo={{ tipo: 'erro', mensagem: 'fora' }} />);
    expect(erro).toContain('indisponível');
    expect(erro).toContain('title="fora"');
  });

  it('FilialDoTopo busca na API com os papéis da sessão', async () => {
    filiais.mockResolvedValue([{ id: 'f1', nome: 'Filial Teste' }]);
    const sessao = sessaoDeClaims({ name: 'Carla', roles: ['gestor_filial'] });
    const html = renderToStaticMarkup(await FilialDoTopo({ sessao: sessao! }));
    expect(html).toContain('Filial Teste');
  });
});
