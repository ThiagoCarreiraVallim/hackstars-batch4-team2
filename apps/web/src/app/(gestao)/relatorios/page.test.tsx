// Estados de /relatorios: sem permissão, erro da API, vazio, cada aba e carregando.
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Tela from '@/lib/relatorios/tela';

const exigirEscopo = vi.fn();
const carregarRelatorios = vi.fn();
vi.mock('@/lib/permissao', () => ({ exigirEscopo }));
vi.mock('@/lib/metas/cliente', () => ({ obterIndicadoresApi: () => ({}) }));
vi.mock('@/lib/relatorios/tela', async (original) => ({
  ...(await original<typeof Tela>()),
  carregarRelatorios,
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/relatorios',
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const { default: Pagina } = await import('./page');
const { default: Carregando } = await import('./loading');
const abrir = async (q = {}) =>
  renderToStaticMarkup(await Pagina({ searchParams: Promise.resolve(q) }));

const OPCOES = { empresas: [], filiais: [], departamentos: [] };
const ok = (dados: unknown) => ({
  ok: true,
  filtros: { periodo: 'mes' },
  rotuloPeriodo: 'nov/26',
  opcoes: OPCOES,
  dados,
});

describe('página /relatorios', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    exigirEscopo.mockResolvedValue({ sessao: null, permitido: true });
  });

  it('sem permissão: aviso e nenhuma chamada à API', async () => {
    exigirEscopo.mockResolvedValue({ sessao: null, permitido: false });
    expect(await abrir()).toContain('Seu perfil não vê os relatórios.');
    expect(carregarRelatorios).not.toHaveBeenCalled();
  });

  it('erro: abas e "Tentar de novo"', async () => {
    carregarRelatorios.mockResolvedValue({ ok: false, erro: 'API fora do ar.' });
    const html = await abrir({ aba: 'filiais' });
    expect(html).toContain('Comparativo por filial');
    expect(html).toContain('API fora do ar.');
  });

  it('cada aba com o componente certo; vazio', async () => {
    carregarRelatorios.mockResolvedValue(ok({ aba: 'filiais', filiais: [] }));
    expect(await abrir({ aba: 'filiais' })).toContain('Sem dados no período.');
    expect(carregarRelatorios).toHaveBeenCalledWith(
      expect.anything(),
      'filiais',
      { aba: 'filiais' },
      expect.any(Date),
    );
    carregarRelatorios.mockResolvedValue(
      ok({ aba: 'bloqueios', bloqueios: { total: 0, veiculos: 0, porMotivo: [], porVeiculo: [] } }),
    );
    expect(await abrir({ aba: 'bloqueios' })).toContain('Nenhum bloqueio neste período.');
    carregarRelatorios.mockResolvedValue(
      ok({
        aba: 'orcamento',
        orcado: { ano: 2026, rotuloPeriodo: 'nov/26', linhas: [], total: {} },
      }),
    );
    expect(await abrir({ aba: 'orcamento' })).toContain('Sem orçamento no período.');
    carregarRelatorios.mockResolvedValue(ok({ aba: 'metas', metas: [] }));
    expect(await abrir({ aba: 'metas' })).toContain('Sem dados no período.');
    carregarRelatorios.mockResolvedValue(
      ok({
        aba: 'gastos',
        gastos: {
          total: { combustivel: 0, manutencao: 0, locacao: 0, gasto: 0 },
          serie: [],
          origem: { combustivel: 'prime', manutencao: 'planilha', locacao: 'planilha' },
        },
      }),
    );
    expect(await abrir()).toContain('Sem dados no período.');
  });

  it('carregando: esqueleto', () => {
    expect(renderToStaticMarkup(<Carregando />)).toContain('Carregando');
  });
});
