import { describe, expect, it, vi } from 'vitest';
import { criarUsuariosApi, urlDaApi } from './cliente';

describe('cliente da API de usuários', () => {
  it('usa a URL local por padrão e tira a barra final', () => {
    expect(urlDaApi({})).toBe('http://localhost:4000');
    expect(urlDaApi({ API_URL: 'http://api:4000/' })).toBe('http://api:4000');
  });
  it('monta o cliente com a URL e o token informados', async () => {
    const http = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ itens: [], total: 0 }), { status: 200 }));
    const api = criarUsuariosApi(async () => 'tok', { API_URL: 'http://api' }, http as never);
    await api.listar();
    expect(http.mock.calls[0]![0]).toBe('http://api/usuarios');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
  });
});
