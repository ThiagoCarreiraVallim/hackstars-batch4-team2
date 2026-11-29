import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  obterSessao: vi.fn(),
  revalidatePath: vi.fn(),
  api: {
    pedir: vi.fn(),
    autorizar: vi.fn(),
    designar: vi.fn(),
    cancelar: vi.fn(),
    detalhe: vi.fn(),
  },
}));

vi.mock('../sessao', () => ({ obterSessao: mocks.obterSessao }));
vi.mock('./cliente', () => ({ obterEmprestimosApi: () => mocks.api }));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));

import { ApiError } from '../usuarios/api';
import { IDS } from './__fixtures__/emprestimos';
import {
  autorizarEmprestimoAcao,
  cancelarEmprestimoAcao,
  designarEmprestimoAcao,
  detalheEmprestimoAcao,
  pedirEmprestimoAcao,
  recusarEmprestimoAcao,
} from './acoes';
import { EmprestimoApiError } from './api';

const sessao = (...papeis: string[]) => ({ papeis, roles: papeis });
const pedido = {
  veiculoId: IDS.strada,
  paraDepartamentoId: IDS.servicos,
  condutorId: IDS.carlos,
  dias: 3,
  motivo: 'Campo',
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.obterSessao.mockResolvedValue(sessao('gestor_filial'));
});

describe('ações de empréstimo', () => {
  it('pedir: gestor de departamento e gestor de frota (#127); valida antes da API; devolve o código', async () => {
    mocks.api.pedir.mockResolvedValue({ codigo: 'EMP-0003' });
    expect(await pedirEmprestimoAcao(pedido)).toEqual({ ok: true, dado: { codigo: 'EMP-0003' } });
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/emprestimos');
    expect(await pedirEmprestimoAcao({ ...pedido, dias: 0, motivo: '' })).toEqual({
      ok: false,
      erros: ['Informe de 1 a 365 dias.', 'Informe o motivo.'],
    });
    mocks.api.pedir.mockRejectedValue(
      new EmprestimoApiError(400, 'x', ['Este veículo já está em empréstimo.']),
    );
    expect(await pedirEmprestimoAcao(pedido)).toEqual({
      ok: false,
      erros: ['Este veículo já está em empréstimo.'],
    });
    mocks.obterSessao.mockResolvedValue(sessao('diretoria'));
    expect(await pedirEmprestimoAcao(pedido)).toMatchObject({ ok: false });
    expect(mocks.api.pedir).toHaveBeenCalledTimes(2);
    mocks.api.pedir.mockResolvedValue({ codigo: 'EMP-0004' });
    mocks.obterSessao.mockResolvedValue(sessao('gestao_frota'));
    expect(await pedirEmprestimoAcao(pedido)).toEqual({ ok: true, dado: { codigo: 'EMP-0004' } });
  });

  it('autorizar e recusar: só o Gestor de Frota; recusa exige motivo', async () => {
    expect(await autorizarEmprestimoAcao(IDS.emp)).toMatchObject({ ok: false });
    mocks.obterSessao.mockResolvedValue(sessao('gestao_frota'));
    expect(await autorizarEmprestimoAcao(IDS.emp)).toEqual({ ok: true });
    expect(mocks.api.autorizar).toHaveBeenCalledWith(IDS.emp, true);
    expect(await autorizarEmprestimoAcao('x')).toMatchObject({ ok: false });
    expect(await recusarEmprestimoAcao(IDS.emp, '  ')).toEqual({
      ok: false,
      erros: ['Informe o motivo da recusa.'],
    });
    expect(await recusarEmprestimoAcao(IDS.emp, ' revisão ')).toEqual({ ok: true });
    expect(mocks.api.autorizar).toHaveBeenLastCalledWith(IDS.emp, false, 'revisão');
    mocks.api.autorizar.mockRejectedValue(new ApiError(409, 'mudou'));
    expect(await recusarEmprestimoAcao(IDS.emp, 'x')).toEqual({ ok: false, erros: ['mudou'] });
    expect(await autorizarEmprestimoAcao(IDS.emp)).toEqual({ ok: false, erros: ['mudou'] });
  });

  it('designar, cancelar e detalhe', async () => {
    expect(await designarEmprestimoAcao(IDS.emp, 'saida', IDS.joao)).toEqual({ ok: true });
    expect(mocks.api.designar).toHaveBeenCalledWith(IDS.emp, 'saida', IDS.joao);
    expect(await designarEmprestimoAcao(IDS.emp, 'saida', '')).toEqual({
      ok: false,
      erros: ['Escolha quem vai fazer o checklist.'],
    });
    expect(await designarEmprestimoAcao(IDS.emp, 'x' as never, IDS.joao)).toMatchObject({
      ok: false,
    });
    mocks.api.designar.mockRejectedValue(new EmprestimoApiError(403, 'Só o gestor', []));
    expect(await designarEmprestimoAcao(IDS.emp, 'devolucao', IDS.joao)).toEqual({
      ok: false,
      erros: ['Só o gestor'],
    });
    expect(await cancelarEmprestimoAcao(IDS.emp)).toEqual({ ok: true });
    mocks.api.cancelar.mockRejectedValue(new ApiError(409, 'Só antes da saída'));
    expect(await cancelarEmprestimoAcao(IDS.emp)).toEqual({
      ok: false,
      erros: ['Só antes da saída'],
    });
    mocks.api.detalhe.mockResolvedValue({ id: IDS.emp });
    expect(await detalheEmprestimoAcao(IDS.emp)).toEqual({ ok: true, dado: { id: IDS.emp } });
    mocks.api.detalhe.mockRejectedValue(new ApiError(403, 'não é seu'));
    expect(await detalheEmprestimoAcao(IDS.emp)).toEqual({ ok: false, erros: ['não é seu'] });
    mocks.api.detalhe.mockRejectedValue(new Error('bug'));
    await expect(detalheEmprestimoAcao(IDS.emp)).rejects.toThrow('bug');
    mocks.obterSessao.mockResolvedValue(sessao('condutor'));
    expect(await cancelarEmprestimoAcao(IDS.emp)).toMatchObject({ ok: false });
    expect(await designarEmprestimoAcao(IDS.emp, 'saida', IDS.joao)).toMatchObject({ ok: false });
    mocks.obterSessao.mockResolvedValue(null);
    expect(await detalheEmprestimoAcao(IDS.emp)).toMatchObject({ ok: false });
  });
});
