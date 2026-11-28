import { describe, expect, it, vi } from 'vitest';
import type { Usuario } from '../repositories/usuario.repository';
import { UsuarioService } from './usuario.service';

const usuario = { id: 'u1', username: 'ana' } as Usuario;

function montar() {
  const repo = {
    listar: vi.fn().mockResolvedValue({ itens: [usuario], total: 1 }),
    buscarPorId: vi.fn().mockResolvedValue(usuario),
    criar: vi.fn().mockResolvedValue(usuario),
    atualizar: vi.fn().mockResolvedValue(undefined),
    definirSenha: vi.fn().mockResolvedValue(undefined),
    definirSuspenso: vi.fn().mockResolvedValue(undefined),
    definirPapeis: vi.fn().mockResolvedValue(undefined),
    excluir: vi.fn().mockResolvedValue(undefined),
  };
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  return { repo, auditoria, service: new UsuarioService(repo, auditoria) };
}

describe('UsuarioService', () => {
  it('lista e busca delegando ao repositório', async () => {
    const { service } = montar();
    expect(await service.listar({ pagina: 1, porPagina: 20 })).toEqual({
      itens: [usuario],
      total: 1,
    });
    expect(await service.buscarPorId('u1')).toBe(usuario);
  });
  it('cria, atribui papéis e audita sem a senha', async () => {
    const { service, repo, auditoria } = montar();
    await service.criar(
      { username: 'ana', nome: 'Ana', senha: 'segredo123', papeis: ['diretoria'] },
      'admin',
    );
    expect(repo.criar).toHaveBeenCalledWith({ username: 'ana', nome: 'Ana', senha: 'segredo123' });
    expect(repo.definirPapeis).toHaveBeenCalledWith('u1', ['diretoria']);
    const registro = auditoria.registrar.mock.calls[0]![0];
    expect(registro).toMatchObject({ atorId: 'admin', acao: 'usuario.criado', entidadeId: 'u1' });
    expect(JSON.stringify(registro)).not.toContain('segredo123');
  });
  it('não mexe em papéis quando a lista é vazia', async () => {
    const { service, repo } = montar();
    await service.criar({ username: 'a', nome: 'A', senha: 'x', papeis: [] }, 'admin');
    expect(repo.definirPapeis).not.toHaveBeenCalled();
  });
  it('atualiza tudo o que veio e audita sem a senha', async () => {
    const { service, repo, auditoria } = montar();
    await service.atualizar(
      'u1',
      { nome: 'N', email: null, senha: 'novasenha1', suspenso: true, papeis: ['diretoria'] },
      'admin',
    );
    expect(repo.atualizar).toHaveBeenCalledWith('u1', { nome: 'N', email: null });
    expect(repo.definirSenha).toHaveBeenCalledWith('u1', 'novasenha1');
    expect(repo.definirSuspenso).toHaveBeenCalledWith('u1', true);
    expect(repo.definirPapeis).toHaveBeenCalledWith('u1', ['diretoria']);
    const registro = auditoria.registrar.mock.calls[0]![0];
    expect(registro.dados).toMatchObject({ senhaAlterada: true, suspenso: true });
    expect(JSON.stringify(registro)).not.toContain('novasenha1');
  });
  it('atualização vazia só chama o que existe', async () => {
    const { service, repo } = montar();
    await service.atualizar('u1', {}, 'admin');
    expect(repo.definirSenha).not.toHaveBeenCalled();
    expect(repo.definirSuspenso).not.toHaveBeenCalled();
    expect(repo.definirPapeis).not.toHaveBeenCalled();
  });
  it('404 antes de alterar quando o usuário não existe', async () => {
    const { service, repo } = montar();
    repo.buscarPorId.mockRejectedValueOnce(new Error('404'));
    await expect(service.atualizar('x', { nome: 'N' }, 'admin')).rejects.toThrow('404');
    expect(repo.atualizar).not.toHaveBeenCalled();
  });
  it('impede suspender a própria conta', async () => {
    const { service } = montar();
    await expect(service.atualizar('u1', { suspenso: true }, 'u1')).rejects.toMatchObject({
      status: 409,
    });
  });
  it('impede tirar da própria conta o acesso à gestão de usuários', async () => {
    const { service } = montar();
    await expect(service.atualizar('u1', { papeis: ['diretoria'] }, 'u1')).rejects.toMatchObject({
      status: 409,
    });
    await expect(service.atualizar('u1', { papeis: ['admin_ti'] }, 'u1')).resolves.toBe(usuario);
  });
  it('exclui e audita; impede excluir a si mesmo', async () => {
    const { service, repo, auditoria } = montar();
    await service.excluir('u1', 'admin');
    expect(repo.excluir).toHaveBeenCalledWith('u1');
    expect(auditoria.registrar.mock.calls[0]![0]).toMatchObject({ acao: 'usuario.excluido' });
    await expect(service.excluir('u1', 'u1')).rejects.toMatchObject({ status: 409 });
  });
  it('falha ao auditar não derruba a operação', async () => {
    const { service, auditoria } = montar();
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    auditoria.registrar.mockRejectedValue(new Error('db fora'));
    await expect(service.excluir('u1', 'admin')).resolves.toBeUndefined();
    expect(erro).toHaveBeenCalled();
    erro.mockRestore();
  });
});
