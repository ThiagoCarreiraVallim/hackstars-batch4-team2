import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  obterSessao: vi.fn(),
  atualizar: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock('./sessao', () => ({ obterSessao: mocks.obterSessao }));
vi.mock('./chamados-api/cliente', () => ({
  obterChamadosApi: () => ({ atualizar: mocks.atualizar }),
}));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));

import { ApiError } from './chamados-api/api';
import {
  reabrirChamado,
  resolverChamado,
  tratarChamado,
  trocarResponsavel,
} from './acoes-chamados';

const sessao = (...papeis: string[]) => ({ roles: papeis, papeis });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.obterSessao.mockResolvedValue(sessao('gestao_frota'));
  mocks.atualizar.mockResolvedValue({});
});

describe('tratarChamado', () => {
  it('nega sem chamados:gerir e não chama a API', async () => {
    mocks.obterSessao.mockResolvedValue(sessao('diretoria'));
    expect(await tratarChamado('c1', 'Borracharia')).toEqual({
      ok: false,
      erro: 'Seu perfil não atende chamados.',
    });
    mocks.obterSessao.mockResolvedValue(null);
    expect((await tratarChamado('c1', 'Borracharia')).ok).toBe(false);
    expect(mocks.atualizar).not.toHaveBeenCalled();
  });
  it('exige um responsável da lista', async () => {
    expect(await tratarChamado('c1', 'Fulano')).toEqual({
      ok: false,
      erro: 'Escolha o responsável antes de tratar.',
    });
    expect(mocks.atualizar).not.toHaveBeenCalled();
  });
  it('valida o id', async () => {
    expect(await tratarChamado('', 'Borracharia')).toEqual({
      ok: false,
      erro: 'Chamado inválido.',
    });
  });
  it('manda em_tratamento com o responsável e revalida /chamados', async () => {
    expect(await tratarChamado('c1', 'Borracharia')).toEqual({ ok: true });
    expect(mocks.atualizar).toHaveBeenCalledWith('c1', {
      status: 'em_tratamento',
      responsavel: 'Borracharia',
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/chamados');
  });
  it('mostra o erro da API sem revalidar', async () => {
    mocks.atualizar.mockRejectedValue(
      new ApiError(409, 'O chamado está resolvido e não pode ir para em_tratamento.'),
    );
    expect(await tratarChamado('c1', 'Borracharia')).toEqual({
      ok: false,
      erro: 'O chamado está resolvido e não pode ir para em_tratamento.',
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
  it('relança erro inesperado', async () => {
    mocks.atualizar.mockRejectedValue(new Error('bug'));
    await expect(tratarChamado('c1', 'Borracharia')).rejects.toThrow('bug');
  });
});

describe('resolverChamado e trocarResponsavel', () => {
  it('resolve (gestor de filial também atende)', async () => {
    mocks.obterSessao.mockResolvedValue(sessao('gestor_filial'));
    expect(await resolverChamado('c1')).toEqual({ ok: true });
    expect(mocks.atualizar).toHaveBeenCalledWith('c1', { status: 'resolvido' });
  });
  it('troca o responsável sem mudar a etapa', async () => {
    expect(await trocarResponsavel('c1', 'Oficina interna')).toEqual({ ok: true });
    expect(mocks.atualizar).toHaveBeenCalledWith('c1', { responsavel: 'Oficina interna' });
    expect((await trocarResponsavel('c1', 'x')).ok).toBe(false);
  });
});

describe('reabrirChamado', () => {
  it('só gestão de frota (ou admin) reabre', async () => {
    mocks.obterSessao.mockResolvedValue(sessao('gestor_filial'));
    expect(await reabrirChamado('c1')).toEqual({
      ok: false,
      erro: 'Só a gestão de frota reabre chamados.',
    });
    expect(mocks.atualizar).not.toHaveBeenCalled();
  });
  it('volta para em_tratamento', async () => {
    expect(await reabrirChamado('c1')).toEqual({ ok: true });
    expect(mocks.atualizar).toHaveBeenCalledWith('c1', { status: 'em_tratamento' });
  });
});
