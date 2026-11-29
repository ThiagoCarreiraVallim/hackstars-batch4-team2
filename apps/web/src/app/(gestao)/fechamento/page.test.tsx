// Estados de /fechamento: sem permissão, erro da API, vazio e carregando.
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FECHAMENTO } from '@/lib/fechamento/__fixtures__/resposta';
import { fechamentoSchema } from '@/lib/fechamento/tela';

const obterSessao = vi.fn();
const get = vi.fn();
vi.mock('@/lib/sessao', () => ({ obterSessao }));
vi.mock('@/lib/metas/cliente', () => ({ obterIndicadoresApi: () => ({ get }) }));
vi.mock('@/lib/fechamento/acoes', () => ({ fecharMesAcao: vi.fn(), reabrirMesAcao: vi.fn() }));

const { default: Pagina } = await import('./page');
const { default: Carregando } = await import('./loading');
const abrir = async (q = {}) =>
  renderToStaticMarkup(await Pagina({ searchParams: Promise.resolve(q) }));

describe('página /fechamento', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    obterSessao.mockResolvedValue({ roles: ['financeiro'] });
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

  it('carregando: esqueleto', () => {
    expect(renderToStaticMarkup(<Carregando />)).toContain('Carregando');
  });
});
