import { describe, expect, it, vi } from 'vitest';
import { ApiError, UsuariosApi } from './api';

const usuario = {
  id: 'u1',
  username: 'ana',
  nome: 'Ana',
  email: null,
  suspenso: false,
  papeis: ['gestao_frota'],
  ultimo_acesso_em: null,
  criado_em: '2026-01-01T00:00:00.000Z',
};

function montar(resposta: Response | Error, token: string | null = 'tok') {
  const http = vi.fn();
  // clone: o corpo de uma Response só pode ser lido uma vez
  if (resposta instanceof Error) http.mockRejectedValue(resposta);
  else http.mockImplementation(async () => resposta.clone());
  const api = new UsuariosApi(
    'http://api',
    async () => token ?? undefined,
    http as unknown as typeof fetch,
  );
  return { api, http };
}
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

describe('UsuariosApi', () => {
  it('lista com query e envia o token', async () => {
    const { api, http } = montar(json({ itens: [usuario], total: 1 }));
    const r = await api.listar({ busca: 'ana', pagina: 2, porPagina: 20 });
    expect(r.total).toBe(1);
    // snake_case da API vira camelCase aqui
    expect(r.itens[0]).toMatchObject({
      ultimoAcessoEm: null,
      criadoEm: '2026-01-01T00:00:00.000Z',
      telefone: null,
    });
    const comTelefone = montar(json({ ...usuario, telefone: '(66) •••••-0001' }));
    expect((await comTelefone.api.buscar('u1')).telefone).toBe('(66) •••••-0001');
    const [url, init] = http.mock.calls[0]!;
    expect(url).toBe('http://api/usuarios?busca=ana&pagina=2&por_pagina=20');
    expect(init.headers.authorization).toBe('Bearer tok');
  });
  it('lista sem query e sem token (sessão simulada)', async () => {
    const { api, http } = montar(json({ itens: [], total: 0 }), null);
    await api.listar();
    const [url, init] = http.mock.calls[0]!;
    expect(url).toBe('http://api/usuarios');
    expect(init.headers.authorization).toBeUndefined();
  });
  it('busca, cria e atualiza com o corpo em JSON', async () => {
    const { api, http } = montar(json(usuario));
    await api.buscar('u 1');
    expect(http.mock.calls[0]![0]).toBe('http://api/usuarios/u%201');
    await api.criar({ username: 'ana', nome: 'Ana', senha: 'senha-forte-1', papeis: [] });
    expect(http.mock.calls[1]![1]).toMatchObject({ method: 'POST' });
    await api.atualizar('u1', { nome: 'N' });
    expect(http.mock.calls[2]![1]).toMatchObject({ method: 'PATCH', body: '{"nome":"N"}' });
    expect(http.mock.calls[2]![1].headers['content-type']).toBe('application/json');
  });
  it('setores do gestor de filial (C4): lê os ids e grava com PUT', async () => {
    const { api, http } = montar(json([{ id: 'd1', nome: 'Serviços', ativo: true }]));
    expect(await api.departamentos('sub 1')).toEqual(['d1']);
    expect(http.mock.calls[0]![0]).toBe('http://api/usuarios/sub%201/departamentos');
    await api.definirDepartamentos('sub-1', ['d1']);
    expect(http.mock.calls[1]![1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ departamento_ids: ['d1'] }),
    });
  });
  it('propaga a mensagem de erro da API', async () => {
    const { api } = montar(json({ statusCode: 409, message: 'Nome de usuário já em uso' }, 409));
    await expect(api.buscar('x')).rejects.toMatchObject({
      status: 409,
      message: 'Nome de usuário já em uso',
    });
  });
  it('junta os campos do erro de validação (400) e mensagens em lista', async () => {
    const corpo = {
      statusCode: 400,
      message: 'Dados inválidos.',
      erros: [{ campo: 'senha', mensagem: 'A senha precisa de 8+ caracteres' }],
    };
    await expect(montar(json(corpo, 400)).api.buscar('x')).rejects.toMatchObject({
      status: 400,
      message: 'senha: A senha precisa de 8+ caracteres',
    });
    await expect(montar(json({ message: ['a', 'b'] }, 422)).api.buscar('x')).rejects.toMatchObject({
      message: 'a; b',
    });
  });
  it('usa mensagem genérica quando a resposta de erro não tem corpo', async () => {
    const { api } = montar(new Response('boom', { status: 500 }));
    await expect(api.buscar('x')).rejects.toMatchObject({
      status: 500,
      message: 'Falha na API (500)',
    });
  });
  it('502 quando a API está fora do ar', async () => {
    const { api } = montar(new Error('ECONNREFUSED'));
    await expect(api.listar()).rejects.toBeInstanceOf(ApiError);
  });
  it('rejeita resposta fora do contrato', async () => {
    const { api } = montar(json({ itens: [{ id: 1 }], total: 1 }));
    await expect(api.listar()).rejects.toThrow();
  });
});
