import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  obterSessao: vi.fn(),
  criar: vi.fn(),
  atualizar: vi.fn(),
  definirDepartamentos: vi.fn(),
  redirect: vi.fn(() => {
    throw new Error('NEXT_REDIRECT');
  }),
  revalidatePath: vi.fn(),
}));

vi.mock('../sessao', () => ({ obterSessao: mocks.obterSessao }));
vi.mock('./cliente', () => ({
  obterUsuariosApi: () => ({
    criar: mocks.criar,
    atualizar: mocks.atualizar,
    definirDepartamentos: mocks.definirDepartamentos,
  }),
}));
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));

import { ApiError } from './api';
import { atualizarUsuarioAcao, criarUsuarioAcao } from './acoes';

// #127: usuários e Logto ficam com o gestor de frota
const admin = { roles: ['gestao_frota'] };
function form(campos: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.append(k, v);
  return f;
}
const valido = { username: 'ana', nome: 'Ana', senha: 'senha-forte-1', papeis: 'diretoria' };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.obterSessao.mockResolvedValue(admin);
});

describe('criarUsuarioAcao', () => {
  it('nega sem o escopo usuarios:gerir e não chama a API', async () => {
    mocks.obterSessao.mockResolvedValue({ roles: ['diretoria'] });
    const r = await criarUsuarioAcao({}, form(valido));
    expect(r.erro).toMatch(/não pode gerir/);
    expect(mocks.criar).not.toHaveBeenCalled();
  });
  it('devolve erros de validação e preserva os valores sem a senha', async () => {
    const r = await criarUsuarioAcao({}, form({ ...valido, senha: 'x' }));
    expect(r.erros?.senha).toBeDefined();
    expect(r.valores).toMatchObject({ username: 'ana', nome: 'Ana' });
    expect(JSON.stringify(r)).not.toContain('senha-forte-1');
    expect(mocks.criar).not.toHaveBeenCalled();
  });
  it('cria, revalida a lista e redireciona', async () => {
    mocks.criar.mockResolvedValue({});
    await expect(criarUsuarioAcao({}, form(valido))).rejects.toThrow('NEXT_REDIRECT');
    expect(mocks.criar).toHaveBeenCalledWith(expect.objectContaining({ username: 'ana' }));
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/usuarios');
    expect(mocks.redirect).toHaveBeenCalledWith('/usuarios?ok=criado');
  });
  it('mostra o erro da API sem redirecionar', async () => {
    mocks.criar.mockRejectedValue(new ApiError(409, 'Nome de usuário já em uso'));
    const r = await criarUsuarioAcao({}, form(valido));
    expect(r.erro).toBe('Nome de usuário já em uso');
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
  it('relança erro inesperado', async () => {
    mocks.criar.mockRejectedValue(new Error('bug'));
    await expect(criarUsuarioAcao({}, form(valido))).rejects.toThrow('bug');
  });
});

describe('atualizarUsuarioAcao', () => {
  it('nega sem permissão', async () => {
    mocks.obterSessao.mockResolvedValue(null);
    expect((await atualizarUsuarioAcao('u1', {}, form({ nome: 'A' }))).erro).toBeDefined();
  });
  it('valida antes de chamar a API', async () => {
    const r = await atualizarUsuarioAcao('u1', {}, form({ nome: '' }));
    expect(r.erros?.nome).toBe('Informe o nome');
    expect(mocks.atualizar).not.toHaveBeenCalled();
  });
  it('atualiza o id informado e redireciona', async () => {
    mocks.atualizar.mockResolvedValue({});
    await expect(atualizarUsuarioAcao('u1', {}, form({ nome: 'Ana' }))).rejects.toThrow(
      'NEXT_REDIRECT',
    );
    expect(mocks.atualizar).toHaveBeenCalledWith('u1', expect.objectContaining({ nome: 'Ana' }));
    expect(mocks.redirect).toHaveBeenCalledWith('/usuarios?ok=atualizado');
  });
  it('mostra o erro da API', async () => {
    mocks.atualizar.mockRejectedValue(new ApiError(409, 'Você não pode suspender a própria conta'));
    const r = await atualizarUsuarioAcao('u1', {}, form({ nome: 'Ana', suspenso: 'on' }));
    expect(r.erro).toMatch(/suspender/);
    expect(r.valores?.suspenso).toBe(true);
  });
});

describe('setores do gestor de filial (C4)', () => {
  const gestor = { ...valido, papeis: 'gestor_filial' };
  it('exige setor antes de chamar a API', async () => {
    const r = await criarUsuarioAcao({}, form(gestor));
    expect(r.erros?.departamentos).toBe('Escolha pelo menos um setor.');
    expect(mocks.criar).not.toHaveBeenCalled();
  });
  it('cria e depois grava os setores no id novo', async () => {
    mocks.criar.mockResolvedValue({ id: 'sub-novo' });
    await expect(criarUsuarioAcao({}, form({ ...gestor, departamentos: 'd1' }))).rejects.toThrow(
      'NEXT_REDIRECT',
    );
    expect(mocks.definirDepartamentos).toHaveBeenCalledWith('sub-novo', ['d1']);
  });
  it('setores que falham depois de salvar viram aviso, sem redirecionar', async () => {
    mocks.atualizar.mockResolvedValue({});
    mocks.definirDepartamentos.mockRejectedValue(
      new ApiError(422, 'Setor descontinuado não pode ser escolhido.'),
    );
    const r = await atualizarUsuarioAcao(
      'u1',
      {},
      form({ nome: 'Ana', papeis: 'gestor_filial', departamentos: 'd9' }),
    );
    expect(r.erro).toMatch(/salvo, mas os setores não: Setor descontinuado/);
    expect(r.valores?.departamentos).toEqual(['d9']);
    expect(mocks.redirect).not.toHaveBeenCalled();
    mocks.definirDepartamentos.mockRejectedValue(new Error('bug'));
    await expect(
      atualizarUsuarioAcao(
        'u1',
        {},
        form({ nome: 'Ana', papeis: 'gestor_filial', departamentos: 'd9' }),
      ),
    ).rejects.toThrow('bug');
  });
  it('quem não é gestor de filial não grava setores', async () => {
    mocks.atualizar.mockResolvedValue({});
    await expect(atualizarUsuarioAcao('u1', {}, form({ nome: 'Ana' }))).rejects.toThrow(
      'NEXT_REDIRECT',
    );
    expect(mocks.definirDepartamentos).not.toHaveBeenCalled();
  });
});
