import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  obterSessao: vi.fn(),
  criar: vi.fn(),
  atualizar: vi.fn(),
  definirSetores: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock('../sessao', () => ({ obterSessao: mocks.obterSessao }));
vi.mock('./cliente', () => ({
  obterDepartamentosApi: () => ({
    criar: mocks.criar,
    atualizar: mocks.atualizar,
    definirSetores: mocks.definirSetores,
  }),
}));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));

import { ApiError } from '../usuarios/api';
import {
  alterarSituacaoDepartamentoAcao,
  criarDepartamentoAcao,
  definirSetoresAcao,
  renomearDepartamentoAcao,
} from './acoes';
import { DepartamentoApiError } from './api';

const frota = { roles: ['gestao_frota'] };
const D1 = '7a000000-0000-4000-8000-0000000000d1';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.obterSessao.mockResolvedValue(frota);
});

describe('ações de departamentos', () => {
  it('nega sem veiculos:editar e não chama a API', async () => {
    mocks.obterSessao.mockResolvedValue({ roles: ['gestor_filial'] });
    expect(await criarDepartamentoAcao('Locação')).toMatchObject({ ok: false });
    expect(await renomearDepartamentoAcao(D1, 'X y')).toMatchObject({ ok: false });
    expect(await alterarSituacaoDepartamentoAcao(D1, false)).toMatchObject({ ok: false });
    expect(mocks.criar).not.toHaveBeenCalled();
    expect(mocks.atualizar).not.toHaveBeenCalled();
  });

  it('cria com o nome normalizado e revalida; nome curto não vai à API', async () => {
    expect(await criarDepartamentoAcao('  Locação  ')).toEqual({ ok: true });
    expect(mocks.criar).toHaveBeenCalledWith('Locação');
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/departamentos');
    expect(await criarDepartamentoAcao('x')).toMatchObject({ ok: false });
    expect(await renomearDepartamentoAcao(D1, '')).toMatchObject({ ok: false });
    expect(mocks.criar).toHaveBeenCalledTimes(1);
  });

  it('renomeia; duplicado vira a mensagem da API', async () => {
    mocks.atualizar.mockRejectedValueOnce(
      new DepartamentoApiError(409, 'Já existe um departamento com esse nome.'),
    );
    expect(await renomearDepartamentoAcao(D1, 'Peças')).toEqual({
      ok: false,
      erro: 'Já existe um departamento com esse nome.',
    });
    expect(await renomearDepartamentoAcao(D1, 'Locação de máquinas')).toEqual({ ok: true });
    expect(mocks.atualizar).toHaveBeenLastCalledWith(D1, { nome: 'Locação de máquinas' });
  });

  it('descontinuar em uso devolve pessoas e veículos; com confirmar passa', async () => {
    mocks.atualizar.mockRejectedValueOnce(
      new DepartamentoApiError(409, 'em uso', { pessoas: 2, veiculos: 3 }),
    );
    expect(await alterarSituacaoDepartamentoAcao(D1, false)).toEqual({
      ok: false,
      erro: 'em uso',
      emUso: { pessoas: 2, veiculos: 3 },
    });
    expect(await alterarSituacaoDepartamentoAcao(D1, false, true)).toEqual({ ok: true });
    expect(mocks.atualizar).toHaveBeenLastCalledWith(D1, { ativo: false, confirmar: true });
  });

  it('erro inesperado não é engolido', async () => {
    mocks.criar.mockRejectedValueOnce(new Error('boom'));
    await expect(criarDepartamentoAcao('Locação')).rejects.toThrow('boom');
  });
});

describe('definirSetoresAcao', () => {
  it('aceita veiculos:editar ou usuarios:gerir; exige setor', async () => {
    mocks.obterSessao.mockResolvedValue({ roles: ['diretoria'] });
    expect(await definirSetoresAcao('sub-g', [D1])).toMatchObject({ ok: false });
    mocks.obterSessao.mockResolvedValue({ scopes: ['usuarios:gerir'] });
    expect(await definirSetoresAcao('sub-g', [])).toEqual({
      ok: false,
      erro: 'Escolha pelo menos um setor.',
    });
    expect(await definirSetoresAcao('sub-g', [D1])).toEqual({ ok: true });
    expect(mocks.definirSetores).toHaveBeenCalledWith('sub-g', [D1]);
    mocks.definirSetores.mockRejectedValueOnce(new ApiError(422, 'Só gestor de filial.'));
    expect(await definirSetoresAcao('sub-c', [D1])).toEqual({
      ok: false,
      erro: 'Só gestor de filial.',
    });
  });
});
