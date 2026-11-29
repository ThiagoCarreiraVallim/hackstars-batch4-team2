import { describe, expect, it, vi } from 'vitest';
import { criarImportacaoApi } from './cliente';

describe('cliente da API de importações', () => {
  it('monta o cliente com a URL e o token informados', async () => {
    const http = vi.fn().mockResolvedValue(new Response('[]', { status: 200 }));
    const api = criarImportacaoApi(async () => 'tok', { API_URL: 'http://api/' }, http as never);
    await api.listar();
    expect(http.mock.calls[0]![0]).toBe('http://api/importacoes');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
  });
});
