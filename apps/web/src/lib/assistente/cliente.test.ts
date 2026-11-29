import { describe, expect, it, vi } from 'vitest';
import { criarAssistenteApi } from './cliente';

describe('cliente da API do assistente', () => {
  it('monta o cliente com a URL da API e o token informado', async () => {
    const http = vi.fn().mockResolvedValue(Response.json([]));
    const api = criarAssistenteApi(
      async () => 'tok',
      { API_URL: 'http://api:4000/' },
      http as never,
    );
    await api.listar();
    expect(http.mock.calls[0]![0]).toBe('http://api:4000/assistente/conversas');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
  });

  it('usa a URL local por padrão e vai sem token na sessão simulada', async () => {
    const http = vi.fn().mockResolvedValue(Response.json([]));
    await criarAssistenteApi(async () => undefined, {}, http as never).listar();
    expect(http.mock.calls[0]![0]).toBe('http://localhost:4000/assistente/conversas');
    expect(http.mock.calls[0]![1].headers.authorization).toBeUndefined();
  });
});
