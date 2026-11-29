// Estados de /precos-rede: sem permissão, carregando, erro, vazio e com dados (#91).
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PRECOS_REDE } from '@/lib/precos-rede/__fixtures__/respostas';
import { precoRedeSchema, recortar } from '@/lib/precos-rede/tela';

const { exigirEscopo, carregarPrecosRede } = vi.hoisted(() => ({
  exigirEscopo: vi.fn(),
  carregarPrecosRede: vi.fn(),
}));
vi.mock('@/lib/permissao', () => ({ exigirEscopo }));
vi.mock('@/lib/metas/cliente', () => ({ obterIndicadoresApi: () => ({}) }));
vi.mock('@/lib/precos-rede/tela', async (original) => ({
  ...(await original<object>()),
  carregarPrecosRede,
}));

const { default: PrecosRedePage } = await import('./page');
const { default: Carregando } = await import('./loading');

const pagina = async (q: Record<string, string> = {}) =>
  renderToStaticMarkup(await PrecosRedePage({ searchParams: Promise.resolve(q) }));

describe('página de preços da rede', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    exigirEscopo.mockResolvedValue({ sessao: null, permitido: true });
  });

  it('carregando', () => {
    expect(renderToStaticMarkup(<Carregando />)).toContain('Carregando preços da rede');
  });

  it('sem permissão: aviso e nenhuma chamada à API', async () => {
    exigirEscopo.mockResolvedValue({ sessao: null, permitido: false });
    expect(await pagina()).toContain('Seu perfil não vê os preços da rede.');
    expect(carregarPrecosRede).not.toHaveBeenCalled();
  });

  it('erro da API', async () => {
    carregarPrecosRede.mockResolvedValue({ ok: false, erro: 'API fora.' });
    const html = await pagina();
    expect(html).toContain('API fora.');
    expect(html).toContain('Tentar de novo');
  });

  it('vazio: ainda sem preços na rede', async () => {
    carregarPrecosRede.mockResolvedValue({ ok: true, ...recortar([], {}) });
    expect(await pagina()).toContain('Nenhum preço da rede ainda.');
  });

  it('com dados: filtros, tabela e fonte com a coleta, sem etiqueta de simulado', async () => {
    const todas = PRECOS_REDE.map((p) => precoRedeSchema.parse(p));
    carregarPrecosRede.mockResolvedValue({ ok: true, ...recortar(todas, { cidade: 'Sinop' }) });
    const html = await pagina({ cidade: 'Sinop' });
    expect(carregarPrecosRede).toHaveBeenCalledWith({}, { cidade: 'Sinop' });
    expect(html).toContain('<option value="Cuiabá">Cuiabá</option>');
    expect(html).toContain('Posto Trevo');
    expect(html).not.toContain('Posto Avenida');
    expect(html).toContain('coleta de 29/11/2026');
    expect(html).not.toContain('simulado');
  });
});
