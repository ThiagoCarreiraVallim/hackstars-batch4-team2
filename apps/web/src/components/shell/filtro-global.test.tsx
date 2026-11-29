import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  AMAZ,
  GESTOR,
  OPCOES,
  OPERACAO,
  SINOP,
  SORRISO,
} from '@/lib/filtro-global/__fixtures__/opcoes';

let query = '';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/painel',
  useSearchParams: () => new URLSearchParams(query),
}));
const { FiltroGlobalTopo, PainelFiltroGlobal, itensSetor, itensUnidade } =
  await import('./filtro-global');

const painel = (props: Partial<Parameters<typeof PainelFiltroGlobal>[0]> = {}) =>
  renderToStaticMarkup(
    <PainelFiltroGlobal
      opcoes={OPCOES}
      valor={{ empresas: [] }}
      onChange={vi.fn()}
      onAplicar={vi.fn()}
      onLimpar={vi.fn()}
      {...props}
    />,
  );

describe('FiltroGlobalTopo', () => {
  it('botão do topo com o resumo da URL; "Toda a frota" sem filtro', () => {
    query = '';
    expect(renderToStaticMarkup(<FiltroGlobalTopo opcoes={OPCOES} />)).toContain('Toda a frota');
    query = `empresa=${AMAZ}&filial_id=${SORRISO}&departamento=${OPERACAO}&periodo=3m`;
    const html = renderToStaticMarkup(<FiltroGlobalTopo opcoes={OPCOES} />);
    expect(html).toContain('Amazônia · Sorriso · Operação');
    expect(html).toContain('aria-label="Empresa, unidade e setor: Amazônia · Sorriso · Operação"');
    expect(html).toContain('aria-haspopup="dialog"');
  });

  it('gestor de filial: cadeado e a unidade dele, mesmo com outra na URL', () => {
    query = `filial_id=${'f9000000-0000-4000-8000-000000000009'}`;
    const html = renderToStaticMarkup(<FiltroGlobalTopo opcoes={GESTOR} />);
    expect(html).toContain('lucide-lock');
    expect(html).toContain('>Sorriso<');
  });
});

describe('PainelFiltroGlobal', () => {
  it('empresa em chips, unidade e setor em selects, Limpar e Aplicar', () => {
    const html = painel({ valor: { empresas: [AMAZ] } });
    expect(html).toContain('aria-label="Empresa"');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Amazônia</);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Araguaia</);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Todas</);
    expect(html).toContain('>Unidade</label>');
    expect(html).toContain('>Setor</label>');
    expect(html).toContain('role="combobox"');
    expect(html).toContain('>Limpar<');
    expect(html).toContain('>Aplicar<');
  });

  it('cascata: unidades das empresas escolhidas, com cidade e código', () => {
    expect(itensUnidade(OPCOES, { empresas: [AMAZ] })).toEqual([
      { valor: 'todos', rotulo: 'Todas as unidades da seleção' },
      { valor: SORRISO, rotulo: 'Sorriso (AMAZ03)' },
      { valor: SINOP, rotulo: 'Sinop (AMAZ04)' },
    ]);
    expect(itensUnidade(OPCOES, { empresas: [] })).toHaveLength(4);
    expect(itensUnidade(OPCOES, { empresas: [] })[0]!.rotulo).toBe('Todas');
    expect(itensSetor(OPCOES).map((s) => s.rotulo)).toEqual(['Todos', 'Operação', 'Comercial']);
  });

  it('gestor: sem chips de empresa, unidade travada com cadeado, setores dele', () => {
    const html = painel({ opcoes: GESTOR });
    expect(html).not.toContain('aria-label="Empresa"');
    expect(html).not.toContain('>Unidade</label>');
    expect(html).toContain('Sorriso (AMAZ03)');
    expect(html).toContain('travada no seu acesso');
    expect(html).toContain('lucide-lock');
    expect(itensSetor(GESTOR).map((s) => s.rotulo)).toEqual(['Todos os seus setores', 'Operação']);
  });
});
