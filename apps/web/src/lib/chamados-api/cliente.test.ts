import { describe, expect, it, vi } from 'vitest';
import { criarChamadosApi } from './cliente';

describe('cliente da API de chamados', () => {
  it('monta o cliente com a URL da API e o token informado', async () => {
    const http = vi.fn().mockResolvedValue(new Response('[]', { status: 200 }));
    const api = criarChamadosApi(async () => 'tok', { API_URL: 'http://api:4000/' }, http as never);
    await api.listar({ etapa: 'novo' });
    expect(http.mock.calls[0]![0]).toBe('http://api:4000/chamados?etapa=novo');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
  });
  it('usa a URL local por padrão', async () => {
    const http = vi.fn().mockResolvedValue(new Response('[]', { status: 200 }));
    await criarChamadosApi(async () => undefined, {}, http as never).departamentos();
    expect(http.mock.calls[0]![0]).toBe('http://localhost:4000/departamentos');
  });
});
