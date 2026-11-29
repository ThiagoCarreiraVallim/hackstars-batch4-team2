import { describe, expect, it, vi } from 'vitest';
import type { LogtoManagement, PapelLogto, UsuarioLogto } from '../auth/logto-management';
import { GestaoUsuariosRepositorioLogto } from './gestao-usuarios.repositorio';

const ANA: UsuarioLogto = {
  id: 'ana1',
  username: 'ana',
  name: 'Ana',
  primaryEmail: 'ana@frota.local',
  primaryPhone: null,
  isSuspended: true,
  lastSignInAt: Date.UTC(2026, 10, 20),
  createdAt: Date.UTC(2026, 10, 1),
};
const CATALOGO: PapelLogto[] = [
  { id: 'r-dir', name: 'diretoria' },
  { id: 'r-frota', name: 'gestao_frota' },
  { id: 'r-cond', name: 'condutor' },
];

function montar(extra: Record<string, ReturnType<typeof vi.fn>> = {}) {
  const logto = {
    usuario: vi.fn().mockResolvedValue(ANA),
    buscarUsuarios: vi.fn().mockResolvedValue({ usuarios: [ANA], total: 7 }),
    criarUsuario: vi.fn().mockResolvedValue({ ...ANA, isSuspended: undefined }),
    alterarUsuario: vi.fn().mockResolvedValue(undefined),
    alterarSenha: vi.fn().mockResolvedValue(undefined),
    definirSuspensao: vi.fn().mockResolvedValue(undefined),
    excluirUsuario: vi.fn().mockResolvedValue(undefined),
    papeisDoUsuario: vi.fn().mockResolvedValue(['gestao_frota', 'papel-de-outro-app']),
    papeisCompletosDoUsuario: vi.fn().mockResolvedValue([CATALOGO[1], CATALOGO[2]]),
    catalogoDePapeis: vi.fn().mockResolvedValue(CATALOGO),
    atribuirPapeis: vi.fn().mockResolvedValue(undefined),
    removerPapel: vi.fn().mockResolvedValue(undefined),
    ...extra,
  };
  return { logto, repo: new GestaoUsuariosRepositorioLogto(logto as unknown as LogtoManagement) };
}

describe('GestaoUsuariosRepositorioLogto', () => {
  it('lista e monta o usuário com papéis conhecidos e datas', async () => {
    const { repo, logto } = montar();
    const lista = await repo.listar({ busca: 'an', pagina: 1, porPagina: 20 });
    expect(logto.buscarUsuarios).toHaveBeenCalledWith({ busca: 'an', pagina: 1, porPagina: 20 });
    expect(lista).toEqual({
      total: 7,
      itens: [
        {
          id: 'ana1',
          username: 'ana',
          nome: 'Ana',
          email: 'ana@frota.local',
          telefone: null,
          suspenso: true,
          papeis: ['gestao_frota'],
          ultimoAcessoEm: new Date('2026-11-20T00:00:00Z'),
          criadoEm: new Date('2026-11-01T00:00:00Z'),
        },
      ],
    });
  });

  it('sem acesso nem suspensão informados: null e false', async () => {
    const { repo } = montar({
      usuario: vi.fn().mockResolvedValue({ ...ANA, isSuspended: undefined, lastSignInAt: null }),
    });
    expect(await repo.buscar('ana1')).toMatchObject({ suspenso: false, ultimoAcessoEm: null });
  });

  it('cria com e sem e-mail', async () => {
    const { repo, logto } = montar();
    await repo.criar({ username: 'ana', nome: 'Ana', senha: 'senha-forte-1', email: 'a@x.com' });
    await repo.criar({ username: 'bia', nome: 'Bia', senha: 'senha-forte-1' });
    expect(logto.criarUsuario.mock.calls).toEqual([
      [{ username: 'ana', name: 'Ana', password: 'senha-forte-1', primaryEmail: 'a@x.com' }],
      [{ username: 'bia', name: 'Bia', password: 'senha-forte-1' }],
    ]);
  });

  it('altera só o que veio e não chama o Logto sem campos', async () => {
    const { repo, logto } = montar();
    await repo.alterar('ana1', { email: null });
    await repo.alterar('ana1', { nome: 'Ana B' });
    await repo.alterar('ana1', {});
    await repo.alterar('ana1', { telefone: '+5566999990001' });
    await repo.alterar('ana1', { telefone: null });
    expect(logto.alterarUsuario.mock.calls).toEqual([
      ['ana1', { primaryEmail: null }],
      ['ana1', { name: 'Ana B' }],
      ['ana1', { primaryPhone: '5566999990001' }],
      ['ana1', { primaryPhone: null }],
    ]);
  });

  it('cria com o WhatsApp só em dígitos e devolve o número mascarado', async () => {
    const { repo, logto } = montar({
      criarUsuario: vi.fn().mockResolvedValue({ ...ANA, primaryPhone: '5566999990001' }),
    });
    const criado = await repo.criar({
      username: 'ana',
      nome: 'Ana',
      senha: 'senha-forte-1',
      telefone: '+5566999990001',
    });
    expect(logto.criarUsuario.mock.calls[0]?.[0]).toMatchObject({ primaryPhone: '5566999990001' });
    expect(criado.telefone).toBe('(66) •••••-0001');
  });

  it('senha, suspensão e exclusão delegam ao cliente', async () => {
    const { repo, logto } = montar();
    await repo.definirSenha('ana1', 'outra-senha-1');
    await repo.definirSuspenso('ana1', false);
    await repo.excluir('ana1');
    expect(logto.alterarSenha).toHaveBeenCalledWith('ana1', 'outra-senha-1');
    expect(logto.definirSuspensao).toHaveBeenCalledWith('ana1', false);
    expect(logto.excluirUsuario).toHaveBeenCalledWith('ana1');
  });

  it('papéis: adiciona e remove só a diferença', async () => {
    const { repo, logto } = montar();
    await repo.definirPapeis('ana1', ['diretoria', 'gestao_frota']);
    expect(logto.atribuirPapeis).toHaveBeenCalledWith('ana1', ['r-dir']);
    expect(logto.removerPapel.mock.calls).toEqual([['ana1', 'r-cond']]);
  });

  it('#127: papel legado no Logto (admin_ti) sai quando o gestor de frota salva os níveis', async () => {
    const { repo, logto } = montar({
      papeisCompletosDoUsuario: vi
        .fn()
        .mockResolvedValue([{ id: 'r-ti', name: 'admin_ti' }, CATALOGO[1]]),
    });
    await repo.definirPapeis('ana1', ['gestao_frota']);
    expect(logto.atribuirPapeis).not.toHaveBeenCalled();
    expect(logto.removerPapel.mock.calls).toEqual([['ana1', 'r-ti']]);
  });

  it('papéis iguais não chamam o Logto; papel fora do tenant vira 503', async () => {
    const { repo, logto } = montar();
    await repo.definirPapeis('ana1', ['gestao_frota', 'condutor']);
    expect(logto.atribuirPapeis).not.toHaveBeenCalled();
    expect(logto.removerPapel).not.toHaveBeenCalled();

    const semCatalogo = montar({ catalogoDePapeis: vi.fn().mockResolvedValue([]) });
    await expect(semCatalogo.repo.definirPapeis('ana1', ['diretoria'])).rejects.toMatchObject({
      status: 503,
      message: expect.stringMatching(/logto:bootstrap/),
    });
  });
});
