// Estados das páginas /veiculos e /veiculos/[id]: sem permissão, erro da API e inexistente.
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const exigirEscopo = vi.fn();
const carregarLista = vi.fn();
const carregarFicha = vi.fn();
const notFound = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});
vi.mock('@/lib/permissao', () => ({ exigirEscopo }));
vi.mock('@/lib/veiculos-api/paginas', () => ({ carregarLista, carregarFicha }));
vi.mock('@/lib/acoes-veiculos', () => ({
  enviarCrlvAcao: vi.fn(),
  liberarCrlvAcao: vi.fn(),
  salvarIntervaloAcao: vi.fn(),
  vincularCondutoresAcao: vi.fn(),
}));
vi.mock('next/navigation', () => ({ notFound }));

const { default: VeiculosPage } = await import('./page');
const { default: FichaPage } = await import('./[id]/page');

const lista = (q = {}) => VeiculosPage({ searchParams: Promise.resolve(q) });
const ficha = (id = 'RQP3E45') =>
  FichaPage({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) });

describe('páginas de veículos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    exigirEscopo.mockResolvedValue({ sessao: null, permitido: true });
  });

  it('sem permissão: aviso e nenhuma chamada à API', async () => {
    exigirEscopo.mockResolvedValue({ sessao: null, permitido: false });
    expect(renderToStaticMarkup(await lista())).toContain('Seu perfil não vê veículos.');
    expect(renderToStaticMarkup(await ficha())).toContain('Seu perfil não vê a ficha do veículo.');
    expect(carregarLista).not.toHaveBeenCalled();
    expect(carregarFicha).not.toHaveBeenCalled();
  });

  it('erro da API: cartão com "Tentar de novo"', async () => {
    carregarLista.mockResolvedValue({ ok: false, erro: 'API fora.', tentarDeNovo: '/veiculos' });
    carregarFicha.mockResolvedValue({ ok: false, erro: 'Falha.', tentarDeNovo: '/veiculos/x' });
    expect(renderToStaticMarkup(await lista())).toContain('Tentar de novo');
    expect(renderToStaticMarkup(await ficha())).toContain('Falha.');
  });

  it('veículo inexistente ou fora do escopo: notFound()', async () => {
    carregarFicha.mockResolvedValue({ ok: false, naoEncontrado: true });
    await expect(ficha()).rejects.toThrow('NEXT_NOT_FOUND');
    expect(notFound).toHaveBeenCalled();
  });
});
