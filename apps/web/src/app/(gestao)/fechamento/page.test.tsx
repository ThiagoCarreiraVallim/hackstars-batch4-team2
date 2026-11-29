// Estados de /fechamento: sem permissão, erro da API, vazio e carregando.
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { F1, F2, FECHAMENTO } from '@/lib/fechamento/__fixtures__/resposta';
import { fechamentoSchema } from '@/lib/fechamento/tela';
import { lerFiltroGlobal } from '@/lib/filtro-global/estado';

const obterSessao = vi.fn();
const get = vi.fn();
vi.mock('@/lib/sessao', () => ({ obterSessao }));
vi.mock('@/lib/metas/cliente', () => ({ obterIndicadoresApi: () => ({ get }) }));
vi.mock('@/lib/fechamento/acoes', () => ({ fecharMesAcao: vi.fn(), reabrirMesAcao: vi.fn() }));
const E1 = 'ea000000-0000-4000-8000-000000000001';
const UNIDADES = [
  { id: F1, nome: 'Sinop', cidade: 'Sinop', codigo: null, empresaId: E1 },
  { id: F2, nome: 'Sorriso', cidade: 'Sorriso', codigo: null, empresaId: E1 },
];
// filtro global da URL, sem a API de opções
vi.mock('@/lib/filtro-global/opcoes', () => ({
  filtroGlobalDaPagina: async (busca: Record<string, string>) => ({
    filtro: lerFiltroGlobal(busca),
    opcoes: { empresas: [], unidades: UNIDADES, setores: [], travado: false },
  }),
}));

const { default: Pagina } = await import('./page');
const { default: Carregando } = await import('./loading');
const abrir = async (q = {}) =>
  renderToStaticMarkup(await Pagina({ searchParams: Promise.resolve(q) }));

describe('página /fechamento', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    obterSessao.mockResolvedValue({ roles: ['gestao_frota'] });
  });

  it('sem permissão (gestor de filial): aviso e nenhuma chamada à API', async () => {
    obterSessao.mockResolvedValue({ roles: ['gestor_filial'] });
    expect(await abrir()).toContain('Seu perfil não vê o fechamento.');
    expect(get).not.toHaveBeenCalled();
  });

  it('erro da API: "Tentar de novo"', async () => {
    get.mockRejectedValue(new Error('rede'));
    const html = await abrir();
    expect(html).toContain('Tentar de novo');
    expect(html).toContain('Não foi possível carregar o fechamento.');
  });

  it('com dados (diretoria só reabre) e sem filiais', async () => {
    get.mockResolvedValue(fechamentoSchema.parse(FECHAMENTO));
    expect(await abrir()).toContain('Fechar out/2026 de Sorriso');
    obterSessao.mockResolvedValue({ roles: ['diretoria'] });
    expect(await abrir()).not.toContain('Fechar out/2026');
    get.mockResolvedValue(fechamentoSchema.parse({ ...FECHAMENTO, filiais: [] }));
    expect(await abrir()).toContain('Nenhuma filial na sua área.');
  });

  it('empresa do filtro global: só as unidades dela (Cuiabá some)', async () => {
    get.mockResolvedValue(fechamentoSchema.parse(FECHAMENTO));
    const html = await abrir({ empresa: E1 });
    expect(html).toContain('Sorriso');
    expect(html).not.toContain('Cuiabá');
    expect(html).toContain('2 filiais');
  });

  it('carregando: esqueleto', () => {
    expect(renderToStaticMarkup(<Carregando />)).toContain('Carregando');
  });
});
