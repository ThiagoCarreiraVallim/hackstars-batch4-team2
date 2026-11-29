import { afterEach, describe, expect, it, vi } from 'vitest';
import { ordemServicoSchema } from './api';
import { ordemApi } from './__fixtures__/respostas';

const revalidatePath = vi.fn();
const obterSessao = vi.fn();
const cadastrarOs = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('../sessao', () => ({ obterSessao }));
vi.mock('./cliente', () => ({ obterOperacaoApi: vi.fn(() => ({})) }));
vi.mock('./ordens-servico', () => ({ cadastrarOs }));

const { acaoCadastrarOs } = await import('./acoes');

const inicial = { ok: null };
const form = (dados: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(dados)) f.set(k, v);
  return f;
};
const os = ordemServicoSchema.parse(ordemApi());

describe('acaoCadastrarOs', () => {
  afterEach(() => vi.clearAllMocks());

  it('nega sem manutencoes:editar, no servidor', async () => {
    obterSessao.mockResolvedValue({ roles: ['gestor_filial'] });
    expect(await acaoCadastrarOs(inicial, form({}))).toEqual({
      ok: false,
      mensagem: 'Seu perfil não pode fazer este cadastro.',
    });
    expect(cadastrarOs).not.toHaveBeenCalled();
  });

  it('cadastra, revalida a tela e responde com o código', async () => {
    obterSessao.mockResolvedValue({ roles: ['gestao_frota'] });
    cadastrarOs.mockResolvedValue({ ok: true, os });
    expect(await acaoCadastrarOs(inicial, form({ placa: 'TST1A23' }))).toEqual({
      ok: true,
      mensagem: 'OS OS-20261128-0003 cadastrada para TST-1A23.',
    });
    expect(cadastrarOs.mock.calls[0]![1]).toEqual({ placa: 'TST1A23' });
    expect(revalidatePath).toHaveBeenCalledWith('/chamados');
    cadastrarOs.mockResolvedValue({ ok: true, os: { ...os, placa: null } });
    expect((await acaoCadastrarOs(inicial, form({}))).mensagem).toBe(
      'OS OS-20261128-0003 cadastrada.',
    );
  });

  it('erro de campo ou da API não revalida', async () => {
    obterSessao.mockResolvedValue({ roles: ['gestao_frota'] });
    cadastrarOs.mockResolvedValue({ ok: false, erros: { placa: 'x' } });
    expect(await acaoCadastrarOs(inicial, form({}))).toEqual({
      ok: false,
      mensagem: 'Confira os campos marcados.',
      erros: { placa: 'x' },
    });
    cadastrarOs.mockResolvedValue({ ok: false, mensagem: 'A API recusou a OS: y' });
    expect((await acaoCadastrarOs(inicial, form({}))).mensagem).toBe('A API recusou a OS: y');
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
