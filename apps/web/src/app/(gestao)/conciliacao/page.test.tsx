// Estados de /conciliacao: sem permissão, erro da API, vazio e carregando.
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONCILIACAO } from '@/lib/conciliacao/__fixtures__/resposta';
import { conciliacaoSchema } from '@/lib/conciliacao/tela';

const exigirEscopo = vi.fn();
const get = vi.fn();
vi.mock('@/lib/permissao', () => ({ exigirEscopo }));
vi.mock('@/lib/metas/cliente', () => ({ obterIndicadoresApi: () => ({ get }) }));
vi.mock('@/lib/conciliacao/acoes', () => ({ aprovarConciliacaoAcao: vi.fn() }));

const { default: Pagina } = await import('./page');
const { default: Carregando } = await import('./loading');
const abrir = async (q = {}) =>
  renderToStaticMarkup(await Pagina({ searchParams: Promise.resolve(q) }));

describe('página /conciliacao', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    exigirEscopo.mockResolvedValue({ sessao: { roles: ['gestao_frota'] }, permitido: true });
  });

  it('sem permissão: aviso e nenhuma chamada à API', async () => {
    exigirEscopo.mockResolvedValue({ sessao: null, permitido: false });
    expect(await abrir()).toContain('Seu perfil não vê a conciliação.');
    expect(get).not.toHaveBeenCalled();
  });

  it('erro da API: "Tentar de novo" com a mensagem', async () => {
    const { ApiError } = await import('@/lib/metas/api');
    get.mockRejectedValue(new ApiError(502, 'API fora do ar.'));
    const html = await abrir({ mes: '2026-10' });
    expect(html).toContain('Tentar de novo');
    expect(html).toContain('API fora do ar.');
  });

  it('com dados e vazio', async () => {
    get.mockResolvedValue(conciliacaoSchema.parse(CONCILIACAO));
    expect(await abrir()).toContain('Aprovar desvio');
    get.mockResolvedValue(conciliacaoSchema.parse({ ...CONCILIACAO, linhas: [] }));
    expect(await abrir()).toContain('Sem dados de km neste mês.');
  });

  it('carregando: esqueleto', () => {
    expect(renderToStaticMarkup(<Carregando />)).toContain('Carregando');
  });
});
