// Estados de /configuracoes: sem permissão, carregando, erro, vazio e com dados (#91).
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const exigirEscopo = vi.fn();
const carregarRegras = vi.fn();
const carregarChecklist = vi.fn();
const carregarSubunidades = vi.fn();
const redirect = vi.fn(() => {
  throw new Error('NEXT_REDIRECT');
});
vi.mock('@/lib/permissao', () => ({ exigirEscopo }));
vi.mock('@/lib/metas/cliente', () => ({ obterIndicadoresApi: () => ({}) }));
vi.mock('@/lib/configuracoes/tela', async (original) => ({
  ...(await original<object>()),
  carregarRegras,
  carregarChecklist,
  carregarSubunidades,
}));
vi.mock('@/lib/configuracoes/acoes', () => ({
  acaoSalvarRegras: vi.fn(),
  acaoSalvarTanques: vi.fn(),
  acaoSalvarTanqueVeiculo: vi.fn(),
  acaoSalvarChecklist: vi.fn(),
  acaoCadastrarSubunidade: vi.fn(),
}));
vi.mock('next/navigation', () => ({ redirect, useRouter: () => ({ refresh: vi.fn() }) }));

const { default: ConfiguracoesPage } = await import('./page');
const { default: Carregando } = await import('./loading');

const pagina = async (q: Record<string, string> = {}) =>
  renderToStaticMarkup(await ConfiguracoesPage({ searchParams: Promise.resolve(q) }));
const GESTORA = { nome: 'Ana', roles: ['gestao_frota'], papeis: ['gestao_frota'] };

describe('página de configurações', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    exigirEscopo.mockResolvedValue({ sessao: GESTORA, permitido: true });
  });

  it('carregando: esqueleto acessível', () => {
    expect(renderToStaticMarkup(<Carregando />)).toContain('Carregando configurações');
  });

  it('sem permissão: aviso, sem chamar a API; quem gere o WhatsApp vai para a aba dele', async () => {
    exigirEscopo.mockResolvedValue({ sessao: { papeis: ['condutor'] }, permitido: false });
    expect(await pagina()).toContain('Seu perfil não altera as configurações.');
    expect(carregarRegras).not.toHaveBeenCalled();
    // gestor de frota com token sem veiculos:editar: só a aba do WhatsApp
    exigirEscopo.mockResolvedValue({ sessao: { papeis: ['gestao_frota'] }, permitido: false });
    await expect(pagina()).rejects.toThrow('NEXT_REDIRECT');
    expect(redirect).toHaveBeenCalledWith('/configuracoes/whatsapp');
  });

  it('erro da API: cartão com "Tentar de novo" para a mesma aba', async () => {
    carregarRegras.mockResolvedValue({ ok: false, erro: 'API fora.' });
    const html = await pagina();
    expect(html).toContain('API fora.');
    expect(html).toContain('Tentar de novo');
    carregarSubunidades.mockResolvedValue({ ok: false, erro: 'Falhou.' });
    expect(await pagina({ aba: 'subunidades', tipo: 'regional' })).toContain(
      'href="/configuracoes?aba=subunidades&amp;tipo=regional"',
    );
    carregarChecklist.mockResolvedValue({ ok: false, erro: 'Caiu.' });
    expect(await pagina({ aba: 'checklist' })).toContain('Caiu.');
  });

  it('vazio e com dados, sem etiqueta de simulado', async () => {
    carregarRegras.mockResolvedValue({
      ok: true,
      geral: null,
      especificas: [],
      tanques: [],
      tanquesVeiculos: { itens: [], total: 0, pagina: 1, paginas: 1 },
    });
    const regras = await pagina({ busca: 'abc', pagina: '2' });
    expect(regras).toContain('Regras e checklist');
    expect(regras).toContain('Regras de abastecimento e checklist padrão do grupo.');
    expect(regras).toContain('Criar regra geral');
    expect(carregarRegras).toHaveBeenCalledWith({}, { busca: 'abc', pagina: '2' });
    expect(regras).not.toContain('simulado');
    carregarChecklist.mockResolvedValue({ ok: true, modelo: null, versoes: [] });
    expect(await pagina({ aba: 'checklist' })).toContain('Nenhum modelo de checklist ativo.');
    carregarSubunidades.mockResolvedValue({ ok: true, subunidades: [] });
    const sub = await pagina({ aba: 'subunidades' });
    expect(sub).toContain('Nenhum centro de custo cadastrado.');
    expect(carregarSubunidades).toHaveBeenCalledWith({}, 'centro_custo');
  });
});
