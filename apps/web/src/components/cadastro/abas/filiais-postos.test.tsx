import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, type FiliaisPostosApi } from '@/lib/cadastro/filiais-postos-api';

vi.mock('@/lib/cadastro/filiais-postos-acoes', () => ({
  acaoCorrigirFilial: vi.fn(),
  acaoCorrigirPosto: vi.fn(),
}));

const { AbaFiliaisPostosCarregada } = await import('./filiais-postos');

function apiFalsa() {
  const fns = {
    filiais: vi
      .fn()
      .mockResolvedValue([{ id: 'f1', empresaId: 'e1', nome: 'Sinop', cidade: 'Sinop', uf: 'MT' }]),
    empresas: vi.fn().mockResolvedValue([{ id: 'e1', nome: 'Amazônia Máquinas' }]),
    postos: vi.fn().mockResolvedValue([
      {
        id: 'p1',
        nome: 'Posto Trevo',
        endereco: null,
        cidade: 'Sinop',
        distanciaKm: null,
        selo: null,
        simulado: true,
        precos: [],
      },
    ]),
  };
  return { fns, api: fns as unknown as FiliaisPostosApi };
}

const render = async (aba: 'filiais' | 'postos', api: FiliaisPostosApi) =>
  renderToStaticMarkup(await AbaFiliaisPostosCarregada({ aba, api }));

describe('AbaFiliaisPostosCarregada', () => {
  it('carrega e mostra a aba pedida', async () => {
    const { api } = apiFalsa();
    const filiais = await render('filiais', api);
    expect(filiais).toContain('Amazônia Máquinas');
    expect(filiais).not.toContain('Posto Trevo');
    expect(await render('postos', api)).toContain('Posto Trevo');
  });

  it('erro da API vira estado vazio', async () => {
    const { fns, api } = apiFalsa();
    fns.postos.mockRejectedValueOnce(new ApiError(403, 'Sem permissão.'));
    const html = await render('postos', api);
    expect(html).toContain('Falha ao carregar');
    expect(html).toContain('Sem permissão.');
  });
});
