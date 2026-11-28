import { describe, expect, it, vi } from 'vitest';
import { UsuarioRepository } from './usuario.repository';

const logtoUser = {
  id: 'u1',
  username: 'ana',
  name: 'Ana',
  primaryEmail: 'ana@x.com',
  isSuspended: false,
  lastSignInAt: 0,
  createdAt: Date.UTC(2026, 0, 2),
};

/** Logto falso: rotas → respostas. */
function logtoFalso(rotas: Record<string, unknown>) {
  const request = vi.fn(async (metodo: string, caminho: string, _opts?: unknown) => {
    const chave = `${metodo} ${caminho}`;
    if (!(chave in rotas)) throw new Error(`rota inesperada: ${chave}`);
    const dados = rotas[chave];
    return { dados, total: Array.isArray(dados) ? 42 : null };
  });
  return { request, repo: new UsuarioRepository({ request } as never) };
}

const papeisDoUsuario = [
  { id: 'r1', name: 'admin_ti' },
  { id: 'rx', name: 'papel_desconhecido' },
];

describe('UsuarioRepository', () => {
  it('lista com busca, total e papéis (ignora papéis fora do rbac)', async () => {
    const { repo, request } = logtoFalso({
      'GET /users': [logtoUser],
      'GET /users/u1/roles': papeisDoUsuario,
    });
    const r = await repo.listar({ busca: 'ana', pagina: 2, porPagina: 10 });
    expect(request).toHaveBeenCalledWith('GET', '/users', {
      query: { page: 2, page_size: 10, search: '%ana%' },
    });
    expect(r.total).toBe(42);
    expect(r.itens[0]).toEqual({
      id: 'u1',
      username: 'ana',
      nome: 'Ana',
      email: 'ana@x.com',
      suspenso: false,
      papeis: ['admin_ti'],
      ultimoAcessoEm: null,
      criadoEm: '2026-01-02T00:00:00.000Z',
    });
  });
  it('usa o tamanho da lista quando o Logto não manda o total', async () => {
    const request = vi.fn(async (_m: string, c: string) =>
      c === '/users' ? { dados: [logtoUser], total: null } : { dados: [], total: null },
    );
    const r = await new UsuarioRepository({ request } as never).listar({
      pagina: 1,
      porPagina: 20,
    });
    expect(r.total).toBe(1);
  });
  it('busca por id', async () => {
    const { repo } = logtoFalso({
      'GET /users/u1': { ...logtoUser, isSuspended: undefined, lastSignInAt: 1000 },
      'GET /users/u1/roles': [],
    });
    const u = await repo.buscarPorId('u1');
    expect(u.suspenso).toBe(false);
    expect(u.ultimoAcessoEm).toBe('1970-01-01T00:00:01.000Z');
  });
  it('cria sem e-mail quando não informado', async () => {
    const { repo, request } = logtoFalso({
      'POST /users': logtoUser,
      'GET /users/u1/roles': [],
    });
    await repo.criar({ username: 'ana', nome: 'Ana', senha: 'senha-forte-1' });
    expect(request).toHaveBeenCalledWith('POST', '/users', {
      body: { username: 'ana', name: 'Ana', password: 'senha-forte-1' },
    });
  });
  it('cria com e-mail', async () => {
    const { repo, request } = logtoFalso({ 'POST /users': logtoUser, 'GET /users/u1/roles': [] });
    await repo.criar({ username: 'ana', nome: 'Ana', email: 'a@x.com', senha: 'senha-forte-1' });
    expect(request.mock.calls[0]![2]).toMatchObject({ body: { primaryEmail: 'a@x.com' } });
  });
  it('atualiza só o que veio e não chama o Logto sem mudança', async () => {
    const { repo, request } = logtoFalso({ 'PATCH /users/u1': {} });
    await repo.atualizar('u1', {});
    expect(request).not.toHaveBeenCalled();
    await repo.atualizar('u1', { nome: 'Novo', email: null });
    expect(request).toHaveBeenCalledWith('PATCH', '/users/u1', {
      body: { name: 'Novo', primaryEmail: null },
    });
  });
  it('define senha, suspensão e exclui', async () => {
    const { repo, request } = logtoFalso({
      'PATCH /users/u1/password': {},
      'PATCH /users/u1/is-suspended': {},
      'DELETE /users/u1': undefined,
    });
    await repo.definirSenha('u1', 'abc12345');
    await repo.definirSuspenso('u1', true);
    await repo.excluir('u1');
    expect(request).toHaveBeenCalledWith('PATCH', '/users/u1/password', {
      body: { password: 'abc12345' },
    });
    expect(request).toHaveBeenCalledWith('PATCH', '/users/u1/is-suspended', {
      body: { isSuspended: true },
    });
    expect(request).toHaveBeenCalledWith('DELETE', '/users/u1');
  });
  it('sincroniza papéis: adiciona os que faltam e remove os que sobram', async () => {
    const { repo, request } = logtoFalso({
      'GET /users/u1/roles': [{ id: 'r1', name: 'admin_ti' }],
      'GET /roles': [
        { id: 'r1', name: 'admin_ti' },
        { id: 'r2', name: 'diretoria' },
      ],
      'POST /users/u1/roles': {},
      'DELETE /users/u1/roles/r1': undefined,
    });
    await repo.definirPapeis('u1', ['diretoria']);
    expect(request).toHaveBeenCalledWith('POST', '/users/u1/roles', { body: { roleIds: ['r2'] } });
    expect(request).toHaveBeenCalledWith('DELETE', '/users/u1/roles/r1');
  });
  it('não chama o Logto se os papéis já são os pedidos', async () => {
    const { repo, request } = logtoFalso({
      'GET /users/u1/roles': [{ id: 'r1', name: 'admin_ti' }],
      'GET /roles': [{ id: 'r1', name: 'admin_ti' }],
    });
    await repo.definirPapeis('u1', ['admin_ti']);
    expect(request).toHaveBeenCalledTimes(2);
  });
  it('falha com mensagem clara se o papel não existe no Logto', async () => {
    const { repo } = logtoFalso({ 'GET /users/u1/roles': [], 'GET /roles': [] });
    await expect(repo.definirPapeis('u1', ['diretoria'])).rejects.toThrow(/logto:bootstrap/);
  });
});
