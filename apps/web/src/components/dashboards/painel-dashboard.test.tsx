import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { NOMES_VAZIOS } from '@/lib/assistente/destino';
import { DADOS, DASHBOARD } from '@/lib/dashboards/__fixtures__/dashboards';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('@/lib/dashboards/acoes', () => ({
  apagarDashboardAcao: vi.fn(),
  atualizarDashboardAcao: vi.fn(),
  salvarPosicoesAcao: vi.fn(),
  removerWidgetAcao: vi.fn(),
}));

const { PainelDashboard, textoCompartilhado } = await import('./painel-dashboard');

const periodos = [
  { valor: 'salvo', rotulo: 'Como foi salvo', href: '/dashboards/d', atual: true },
  { valor: 'mes', rotulo: 'Mês atual', href: '/dashboards/d?periodo=mes', atual: false },
];

const render = (props: Partial<Parameters<typeof PainelDashboard>[0]> = {}) =>
  renderToStaticMarkup(
    <PainelDashboard
      dashboard={DASHBOARD}
      dados={DADOS}
      erroDados={null}
      atualizacao="Dados de agora · atualizado às 11:05"
      periodos={periodos}
      permitidos={['/painel']}
      nomes={NOMES_VAZIOS}
      {...props}
    />,
  );

describe('PainelDashboard', () => {
  it('dono: título, atualização, período, Atualizar, Editar grade e mais ações', () => {
    const html = render();
    expect(html).toContain('Semana da filial');
    expect(html).toContain('Dados de agora · atualizado às 11:05');
    expect(html).toContain('aria-label="Período dos widgets"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('href="/dashboards/d?periodo=mes"');
    expect(html).toContain('Atualizar');
    expect(html).toContain('Editar grade');
    expect(html).toContain('aria-label="Mais ações"');
    expect(html).toContain('Diesel do mês');
    // sem selo de demonstração
    expect(html).not.toMatch(/demonstra|simulad/i);
  });

  it('compartilhado com a pessoa: só leitura, sem editar', () => {
    const html = render({ dashboard: { ...DASHBOARD, proprio: false } });
    expect(html).toContain('Compartilhado com você · só leitura');
    expect(html).not.toContain('Editar grade');
    expect(html).not.toContain('Mais ações');
  });

  it('vazio: leva ao assistente; erro dos dados aparece como alerta', () => {
    const vazio = render({ dashboard: { ...DASHBOARD, widgets: [] } });
    expect(vazio).toContain('Nenhum widget ainda');
    expect(vazio).toContain('href="/assistente"');
    expect(vazio).not.toContain('Editar grade');
    expect(render({ dados: null, erroDados: 'Não deu para atualizar.' })).toContain('role="alert"');
  });

  it('texto do compartilhamento com os nomes dos papéis', () => {
    expect(textoCompartilhado([])).toBeNull();
    expect(textoCompartilhado(['diretoria', 'gestor_filial'])).toBe(
      'Compartilhado com Diretoria, Gestor de departamento',
    );
  });
});
