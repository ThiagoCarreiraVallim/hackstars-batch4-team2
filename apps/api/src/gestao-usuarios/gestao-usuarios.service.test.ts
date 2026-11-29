import { describe, expect, it, vi } from 'vitest';
import { GestaoUsuariosRepositorioFalso } from '../__fixtures__/gestao-usuarios';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { UsuariosService } from '../auth/usuarios.service';
import type { AuditoriaService } from '../core/auditoria.service';
import { GestaoUsuariosService } from './gestao-usuarios.service';

const admin = (logtoId = 'admin1'): Autenticado => ({
  ...SERVICO,
  tipo: 'pessoa',
  logtoId,
  papel: 'gestao_frota',
  papeis: ['gestao_frota'],
});

function montar() {
  const repo = new GestaoUsuariosRepositorioFalso().semear(
    { id: 'admin1', username: 'admin', papeis: ['gestao_frota'] },
    { id: 'u2', username: 'joao', nome: 'João', papeis: ['condutor'] },
  );
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const usuarios = {
    sincronizarUm: vi.fn().mockResolvedValue(undefined),
    whatsappEmUso: vi.fn().mockResolvedValue(false),
  };
  const servico = new GestaoUsuariosService(
    repo,
    auditoria as unknown as AuditoriaService,
    usuarios as unknown as UsuariosService,
  );
  return { repo, auditoria, usuarios, servico };
}

describe('GestaoUsuariosService', () => {
  it('lista e busca pelo repositório', async () => {
    const { servico } = montar();
    expect((await servico.listar({ pagina: 1, porPagina: 20 })).total).toBe(2);
    expect((await servico.buscar('u2')).username).toBe('joao');
  });

  it('cria com papéis, audita sem senha e sincroniza a tabela usuarios', async () => {
    const { repo, auditoria, usuarios, servico } = montar();
    const criado = await servico.criar(
      { username: 'maria', nome: 'Maria', senha: 'senha-forte-1', papeis: ['gestao_frota'] },
      admin(),
    );
    expect(criado).toMatchObject({ username: 'maria', papeis: ['gestao_frota'] });
    expect(repo.escritas).toEqual([`criar:${criado.id}`, `papeis:${criado.id}`]);
    expect(auditoria.registrar).toHaveBeenCalledWith({
      atorId: 'admin1',
      acao: 'usuario.criado',
      entidade: 'usuario',
      entidadeId: criado.id,
      dados: { username: 'maria', papeis: ['gestao_frota'] },
    });
    expect(JSON.stringify(auditoria.registrar.mock.calls)).not.toContain('senha-forte-1');
    expect(usuarios.sincronizarUm).toHaveBeenCalledWith(criado.id);
  });

  it('cria sem papéis sem chamar definirPapeis', async () => {
    const { repo, servico } = montar();
    const criado = await servico.criar(
      { username: 'bia', nome: 'Bia', senha: 'senha-forte-1', papeis: [] },
      admin(),
    );
    expect(repo.escritas).toEqual([`criar:${criado.id}`]);
  });

  it('atualiza campos, senha, suspensão e papéis; audita só os nomes dos campos', async () => {
    const { repo, auditoria, servico } = montar();
    const r = await servico.atualizar(
      'u2',
      { nome: 'João S', senha: 'nova-senha-1', suspenso: true, papeis: ['gestor_filial'] },
      admin(),
    );
    expect(r).toMatchObject({ nome: 'João S', suspenso: true, papeis: ['gestor_filial'] });
    expect(repo.senhas.get('u2')).toBe('nova-senha-1');
    expect(repo.escritas).toEqual(['alterar:u2', 'senha:u2', 'suspenso:u2', 'papeis:u2']);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'usuario.atualizado',
        entidadeId: 'u2',
        dados: {
          campos: ['nome', 'suspenso', 'papeis'],
          senhaAlterada: true,
          papeis: ['gestor_filial'],
          suspenso: true,
        },
      }),
    );
    expect(JSON.stringify(auditoria.registrar.mock.calls)).not.toContain('nova-senha-1');
  });

  it('WhatsApp do agente: 409 se outro ativo usa; audita só o final', async () => {
    const { repo, auditoria, usuarios, servico } = montar();
    usuarios.whatsappEmUso.mockResolvedValueOnce(true);
    await expect(
      servico.atualizar('u2', { telefone: '+5566999990001' }, admin()),
    ).rejects.toMatchObject({ status: 409 });
    expect(usuarios.whatsappEmUso).toHaveBeenCalledWith('+5566999990001', 'u2');
    expect(repo.escritas).toEqual([]);

    const r = await servico.atualizar('u2', { telefone: '+5566999990001' }, admin());
    expect(r.telefone).toBe('(66) •••••-0001');
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'usuario.telefone_alterado',
        entidadeId: 'u2',
        dados: { final: '***0001', removido: false },
      }),
    );
    await servico.atualizar('u2', { telefone: null }, admin());
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'usuario.telefone_alterado',
        dados: { final: null, removido: true },
      }),
    );
    expect(JSON.stringify(auditoria.registrar.mock.calls)).not.toContain('999990001');

    const criado = await servico.criar(
      {
        username: 'rui',
        nome: 'Rui',
        senha: 'senha-forte-1',
        papeis: [],
        telefone: '+5566999990002',
      },
      admin(),
    );
    expect(criado.telefone).toBe('(66) •••••-0002');
    usuarios.whatsappEmUso.mockResolvedValueOnce(true);
    await expect(
      servico.criar(
        {
          username: 'ze',
          nome: 'Zé',
          senha: 'senha-forte-1',
          papeis: [],
          telefone: '+5566999990002',
        },
        admin(),
      ),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('404 antes de alterar quem não existe', async () => {
    const { repo, servico } = montar();
    await expect(servico.atualizar('nao-existe', { nome: 'X' }, admin())).rejects.toMatchObject({
      status: 404,
    });
    expect(repo.escritas).toEqual([]);
  });

  it('não deixa suspender a si mesmo nem tirar o próprio acesso à gestão', async () => {
    const { servico } = montar();
    await expect(servico.atualizar('admin1', { suspenso: true }, admin())).rejects.toMatchObject({
      status: 409,
      message: expect.stringMatching(/suspender/),
    });
    await expect(
      servico.atualizar('admin1', { papeis: ['diretoria'] }, admin()),
    ).rejects.toMatchObject({ status: 409 });
    // manter o gestor de frota na própria conta pode
    await expect(
      servico.atualizar('admin1', { papeis: ['gestao_frota', 'diretoria'] }, admin()),
    ).resolves.toMatchObject({ papeis: ['gestao_frota', 'diretoria'] });
  });

  it('exclui outro usuário e audita; a si mesmo não', async () => {
    const { repo, auditoria, servico } = montar();
    await expect(servico.excluir('admin1', admin())).rejects.toMatchObject({ status: 409 });
    await servico.excluir('u2', admin());
    expect(repo.usuarios.map((u) => u.id)).toEqual(['admin1']);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'usuario.excluido', dados: { username: 'joao' } }),
    );
  });

  it('falha na auditoria ou na sincronização não derruba a resposta', async () => {
    const { auditoria, usuarios, servico } = montar();
    auditoria.registrar.mockRejectedValue(new Error('banco fora'));
    usuarios.sincronizarUm.mockRejectedValue(new Error('logto fora'));
    await expect(servico.atualizar('u2', { nome: 'J' }, admin())).resolves.toMatchObject({
      nome: 'J',
    });
    await expect(servico.excluir('u2', admin())).resolves.toBeUndefined();
  });
});
