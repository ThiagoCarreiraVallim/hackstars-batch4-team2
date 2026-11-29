import { afterEach, describe, expect, it, vi } from 'vitest';

const api = {
  criarPessoa: vi.fn(),
  criarVeiculo: vi.fn(),
  corrigirPessoa: vi.fn(),
  corrigirVeiculo: vi.fn(),
};
const sessao = vi.fn();
const revalidatePath = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('./cliente', () => ({ obterCadastroApi: () => api }));
vi.mock('../sessao', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  obterSessao: () => sessao(),
}));

const { cadastrarPessoa, cadastrarVeiculo, corrigirPessoa, corrigirVeiculo } =
  await import('./acoes');
const { ApiError } = await import('./api');
const { sessaoSimulada } = await import('../sessao');

const form = (campos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
};
const inicial = { ok: null };
const pessoa = form({
  nome: 'Rita',
  papel: 'condutor',
  filial_id: 'f1',
  celulares: '65 98888-0002',
});
const veiculo = form({
  placa: 'ABC1D23',
  marca: 'Fiat',
  modelo: 'Mobi',
  capacidade_tanque_l: '47',
  filial_id: 'f1',
});

describe('Server Actions do cadastro', () => {
  afterEach(() => vi.clearAllMocks());

  it('cadastrar pessoa devolve a senha temporária só no estado', async () => {
    sessao.mockReturnValue(sessaoSimulada('gestao_frota', {}));
    api.criarPessoa.mockResolvedValue({
      pessoaId: 'p1',
      nome: 'Rita',
      senhaTemporaria: '482913',
      telefones: ['(65) •••••-0002'],
    });
    expect(await cadastrarPessoa(inicial, pessoa)).toEqual({
      ok: true,
      mensagem: 'Pessoa cadastrada.',
      aviso: undefined,
      senha: { nome: 'Rita', senhaTemporaria: '482913', telefones: ['(65) •••••-0002'] },
    });
    expect(revalidatePath).toHaveBeenCalledWith('/cadastro');
  });

  it('sem senha (Logto fora) devolve o aviso', async () => {
    sessao.mockReturnValue(sessaoSimulada('gestor_filial', {}));
    api.criarPessoa.mockResolvedValue({
      pessoaId: 'p1',
      nome: 'Rita',
      senhaTemporaria: null,
      telefones: [],
      aviso: 'Pessoa cadastrada, mas o acesso não foi criado.',
    });
    const r = await cadastrarPessoa(inicial, pessoa);
    expect(r).toMatchObject({
      ok: true,
      senha: undefined,
      aviso: expect.stringContaining('acesso'),
    });
  });

  it('valida antes de chamar a API e mostra o erro da API', async () => {
    sessao.mockReturnValue(sessaoSimulada('gestao_frota', {}));
    expect(await cadastrarPessoa(inicial, form({}))).toMatchObject({ ok: false });
    expect(api.criarPessoa).not.toHaveBeenCalled();
    api.criarVeiculo.mockRejectedValueOnce(new ApiError(409, 'Esta placa já está cadastrada.'));
    expect(await cadastrarVeiculo(inicial, veiculo)).toEqual({
      ok: false,
      erros: ['Esta placa já está cadastrada.'],
    });
    api.criarVeiculo.mockRejectedValueOnce(new Error('x'));
    expect((await cadastrarVeiculo(inicial, veiculo)).erros?.[0]).toContain('Tente de novo');
    api.criarVeiculo.mockResolvedValueOnce({});
    expect(await cadastrarVeiculo(inicial, veiculo)).toEqual({
      ok: true,
      mensagem: 'Veículo cadastrado.',
    });
  });

  it('correção só para a gestão de frota', async () => {
    sessao.mockReturnValue(sessaoSimulada('gestor_filial', {}));
    expect(await corrigirPessoa('p1', inicial, pessoa)).toMatchObject({ ok: false });
    expect(api.corrigirPessoa).not.toHaveBeenCalled();
    sessao.mockReturnValue(sessaoSimulada('gestao_frota', {}));
    api.corrigirPessoa.mockResolvedValue({ aviso: undefined });
    expect(await corrigirPessoa('p1', inicial, pessoa)).toMatchObject({ ok: true });
    expect(api.corrigirPessoa).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({ nome: 'Rita' }),
    );
    api.corrigirVeiculo.mockResolvedValue({});
    expect(await corrigirVeiculo('v1', inicial, veiculo)).toEqual({
      ok: true,
      mensagem: 'Veículo corrigido.',
    });
    api.corrigirVeiculo.mockRejectedValueOnce(new ApiError(404, 'Veículo não encontrado.'));
    expect((await corrigirVeiculo('v1', inicial, veiculo)).erros).toEqual([
      'Veículo não encontrado.',
    ]);
    sessao.mockReturnValue(null);
    expect((await cadastrarVeiculo(inicial, veiculo)).ok).toBe(false);
  });
});
