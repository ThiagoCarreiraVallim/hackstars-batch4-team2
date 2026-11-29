import { afterEach, describe, expect, it, vi } from 'vitest';
import { sessaoSimulada } from '../sessao';
import type * as Sessao from '../sessao';

const api = { corrigirFilial: vi.fn(), corrigirPosto: vi.fn() };
const sessao = vi.fn();
const revalidatePath = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('./filiais-postos-cliente', () => ({ obterFiliaisPostosApi: () => api }));
vi.mock('../sessao', async (original) => ({
  ...(await original<typeof Sessao>()),
  obterSessao: () => sessao(),
}));

const { acaoCorrigirFilial, acaoCorrigirPosto } = await import('./filiais-postos-acoes');
const { ApiError } = await import('./filiais-postos-api');

const form = (campos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
};
const inicial = { ok: null };

describe('acaoCorrigirFilial', () => {
  afterEach(() => vi.clearAllMocks());

  it('sem gestão de frota não chama a API', async () => {
    sessao.mockResolvedValue(sessaoSimulada('gestor_filial', {}));
    const r = await acaoCorrigirFilial('f1', inicial, form({}));
    expect(r.ok).toBe(false);
    expect(api.corrigirFilial).not.toHaveBeenCalled();
  });

  it('valida, grava e revalida o Cadastro', async () => {
    sessao.mockResolvedValue(sessaoSimulada('gestao_frota', {}));
    expect(await acaoCorrigirFilial('f1', inicial, form({ nome: 'X' }))).toMatchObject({
      ok: false,
      erros: { empresa_id: 'Escolha a empresa.' },
    });
    api.corrigirFilial.mockResolvedValueOnce({ nome: 'Sinop' });
    const r = await acaoCorrigirFilial(
      'f1',
      inicial,
      form({ empresa_id: 'e1', nome: 'Sinop', cidade: 'Sinop' }),
    );
    expect(r).toEqual({ ok: true, mensagem: 'Filial Sinop corrigida.' });
    expect(api.corrigirFilial).toHaveBeenCalledWith('f1', {
      empresa_id: 'e1',
      nome: 'Sinop',
      cidade: 'Sinop',
    });
    expect(revalidatePath).toHaveBeenCalledWith('/cadastro');
  });

  it('erro da API vira mensagem', async () => {
    sessao.mockResolvedValue(sessaoSimulada('gestao_frota', {}));
    api.corrigirFilial.mockRejectedValueOnce(new ApiError(404, 'Empresa não encontrada.'));
    const r = await acaoCorrigirFilial(
      'f1',
      inicial,
      form({ empresa_id: 'e9', nome: 'Sinop', cidade: 'Sinop' }),
    );
    expect(r).toEqual({ ok: false, mensagem: 'Empresa não encontrada.' });
  });
});

describe('acaoCorrigirPosto', () => {
  afterEach(() => vi.clearAllMocks());

  it('preço inválido não chama a API; válido manda só o que mudou', async () => {
    sessao.mockResolvedValue(sessaoSimulada('gestao_frota', {}));
    expect(
      await acaoCorrigirPosto('p1', {}, inicial, form({ nome: 'Trevo', preco_diesel: '0' })),
    ).toMatchObject({ ok: false, erros: { preco_diesel: 'Preço do diesel inválido.' } });
    expect(api.corrigirPosto).not.toHaveBeenCalled();

    api.corrigirPosto.mockResolvedValueOnce({ nome: 'Trevo' });
    const r = await acaoCorrigirPosto(
      'p1',
      { diesel: 6.2 },
      inicial,
      form({ nome: 'Trevo', preco_diesel: '6,10' }),
    );
    expect(r).toEqual({ ok: true, mensagem: 'Posto Trevo corrigido.' });
    expect(api.corrigirPosto).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({ precos: { diesel: 6.1 } }),
    );
  });

  it('sem permissão e falha genérica', async () => {
    sessao.mockResolvedValue(null);
    expect((await acaoCorrigirPosto('p1', {}, inicial, form({ nome: 'X' }))).ok).toBe(false);
    sessao.mockResolvedValue(sessaoSimulada('gestao_frota', {}));
    api.corrigirPosto.mockRejectedValueOnce(new Error('x'));
    expect(await acaoCorrigirPosto('p1', {}, inicial, form({ nome: 'X' }))).toEqual({
      ok: false,
      mensagem: 'Não foi possível salvar agora. Tente de novo em instantes.',
    });
  });
});
