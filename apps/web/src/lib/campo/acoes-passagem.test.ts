import { afterEach, describe, expect, it, vi } from 'vitest';

const revalidatePath = vi.fn();
const obterSessao = vi.fn();
const carregarContextoCampo = vi.fn();
const carregarPassagem = vi.fn();
const registrarPassagem = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (n: string) => (n === 'frotai_campo_veiculo' ? { value: 'v1' } : undefined),
  }),
}));
vi.mock('../sessao', () => ({ obterSessao }));
vi.mock('./api', () => ({ obterCampoApi: vi.fn(() => ({ api: true })) }));
vi.mock('./contexto', () => ({
  COOKIE_VEICULO_CAMPO: 'frotai_campo_veiculo',
  carregarContextoCampo,
}));
vi.mock('./passagem', () => ({ carregarPassagem, registrarPassagem }));

const { acaoPassagem } = await import('./acoes-passagem');

const inicial = { ok: null };
const form = (dados: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(dados)) f.set(k, v);
  return f;
};
const veiculoAtual = { id: 'v1', placa: 'TST1A23' };
const ctxOk = { tipo: 'ok', condutorId: 'c1', veiculoAtual };

describe('acaoPassagem', () => {
  afterEach(() => vi.clearAllMocks());

  it('nega sem checklists:criar', async () => {
    obterSessao.mockResolvedValue({ roles: ['financeiro'] });
    expect((await acaoPassagem(inicial, form({}))).ok).toBe(false);
    expect(carregarContextoCampo).not.toHaveBeenCalled();
  });

  it('usa o condutor e o veículo da sessão (cookie validado), grava e revalida', async () => {
    obterSessao.mockResolvedValue({ roles: ['condutor'] });
    carregarContextoCampo.mockResolvedValue(ctxOk);
    carregarPassagem.mockResolvedValue({ ok: true, dados: { candidatos: [{ id: 'c2' }] } });
    registrarPassagem.mockResolvedValue({ ok: true, mensagem: 'Pronto' });
    expect(await acaoPassagem(inicial, form({ modo: 'devolvi' }))).toEqual({
      ok: true,
      mensagem: 'Pronto',
    });
    expect(carregarContextoCampo).toHaveBeenCalledWith({ api: { api: true }, veiculoCookie: 'v1' });
    expect(registrarPassagem).toHaveBeenCalledWith(
      { api: true },
      { condutorId: 'c1', veiculo: veiculoAtual, candidatos: [{ id: 'c2' }] },
      { modo: 'devolvi' },
    );
    expect(revalidatePath).toHaveBeenCalledWith('/campo', 'layout');
  });

  it('sem contexto ou sem veículo, ou falha ao carregar: não grava', async () => {
    obterSessao.mockResolvedValue({ roles: ['condutor'] });
    carregarContextoCampo.mockResolvedValue({ tipo: 'erro', mensagem: 'x' });
    expect((await acaoPassagem(inicial, form({}))).mensagem).toMatch(/Recarregue/);
    carregarContextoCampo.mockResolvedValue({ ...ctxOk, veiculoAtual: null });
    expect((await acaoPassagem(inicial, form({}))).ok).toBe(false);
    carregarContextoCampo.mockResolvedValue(ctxOk);
    carregarPassagem.mockResolvedValue({ ok: false, proibido: false, mensagem: 'fora do ar' });
    expect(await acaoPassagem(inicial, form({}))).toEqual({ ok: false, mensagem: 'fora do ar' });
    carregarPassagem.mockResolvedValue({ ok: true, dados: { candidatos: [] } });
    registrarPassagem.mockResolvedValue({ ok: false, mensagem: 'Confira' });
    expect((await acaoPassagem(inicial, form({}))).ok).toBe(false);
    expect(registrarPassagem).toHaveBeenCalledTimes(1);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
