import { describe, expect, it, vi } from 'vitest';
import { HttpError } from './errors';
import { LogtoManagementClient } from './logto-management.client';

const json = (corpo: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(corpo), { status: 200, ...init });
const token = () => json({ access_token: 'tok', expires_in: 3600 });

function criar(respostas: Response[], extra: { appId?: string } = {}) {
  const fetchMock = vi.fn();
  for (const r of respostas) fetchMock.mockResolvedValueOnce(r);
  const client = new LogtoManagementClient({
    endpoint: 'http://logto',
    appId: extra.appId ?? 'id',
    appSecret: 'secret',
    fetch: fetchMock as unknown as typeof fetch,
    agora: () => 0,
  });
  return { client, fetchMock };
}

describe('LogtoManagementClient', () => {
  it('pede token M2M, usa na chamada e lê o total', async () => {
    const { client, fetchMock } = criar([
      token(),
      json([{ id: 'u' }], { headers: { 'total-number': '7' } }),
    ]);
    const r = await client.request('GET', '/users', { query: { page: 2, search: undefined } });
    expect(r).toEqual({ dados: [{ id: 'u' }], total: 7 });
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(String(url)).toBe('http://logto/api/users?page=2');
    expect(init.headers.authorization).toBe('Bearer tok');
    expect(fetchMock.mock.calls[0]![1].headers.authorization).toMatch(/^Basic /);
  });
  it('reaproveita o token até perto de vencer', async () => {
    const { client, fetchMock } = criar([token(), json({}), json({})]);
    await client.request('GET', '/a');
    await client.request('GET', '/b');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it('envia o corpo como JSON e aceita 204', async () => {
    const { client, fetchMock } = criar([token(), new Response(null, { status: 204 })]);
    const r = await client.request('PATCH', '/x', { body: { a: 1 } });
    expect(r.dados).toBeUndefined();
    expect(fetchMock.mock.calls[1]![1].body).toBe('{"a":1}');
  });
  it('responde 503 sem credenciais M2M', async () => {
    const { client } = criar([], { appId: '' });
    await expect(client.request('GET', '/users')).rejects.toMatchObject({ status: 503 });
  });
  it('responde 502 quando o Logto recusa as credenciais', async () => {
    const { client } = criar([json({}, { status: 401 })]);
    await expect(client.request('GET', '/users')).rejects.toMatchObject({ status: 502 });
  });
  it('responde 502 quando o Logto está fora do ar', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    const client = new LogtoManagementClient({
      endpoint: 'http://logto',
      appId: 'a',
      appSecret: 'b',
      fetch: fetchMock as unknown as typeof fetch,
    });
    await expect(client.request('GET', '/users')).rejects.toMatchObject({ status: 502 });
  });
  it('502 quando a chamada falha depois do token', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(token()).mockRejectedValueOnce(new Error('x'));
    const client = new LogtoManagementClient({
      endpoint: 'http://logto',
      appId: 'a',
      appSecret: 'b',
      fetch: fetchMock as unknown as typeof fetch,
    });
    await expect(client.request('GET', '/users')).rejects.toBeInstanceOf(HttpError);
  });
  it.each([
    [404, {}, 404, 'Usuário não encontrado'],
    [422, { code: 'user.username_already_in_use' }, 409, 'Nome de usuário já em uso'],
    [422, { code: 'user.email_already_in_use' }, 409, 'E-mail já em uso'],
    [422, { code: 'outro', message: 'ruim' }, 422, 'Logto recusou os dados: ruim'],
    [500, {}, 502, 'Falha no Logto (500)'],
  ])('traduz erro %s %j', async (status, corpo, esperado, mensagem) => {
    const { client } = criar([token(), json(corpo, { status })]);
    await expect(client.request('GET', '/users/x')).rejects.toMatchObject({
      status: esperado,
      message: mensagem,
    });
  });
});
