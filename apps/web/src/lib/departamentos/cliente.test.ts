import { describe, expect, it, vi } from 'vitest';
import { carregarSetoresAtivos, criarDepartamentosApi, opcoesDepartamento } from './cliente';

describe('cliente da API de departamentos', () => {
  it('monta o cliente com a URL e o token informados', async () => {
    const http = vi.fn().mockResolvedValue(new Response('[]', { status: 200 }));
    const api = criarDepartamentosApi(async () => 'tok', { API_URL: 'http://api/' }, http as never);
    await api.listar();
    expect(http.mock.calls[0]![0]).toBe('http://api/departamentos');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
  });
});

describe('carregarSetoresAtivos', () => {
  it('só os ativos, como opção; falha vira lista vazia', async () => {
    const listar = vi.fn().mockResolvedValueOnce([
      { id: 'd1', codigo: 'a', nome: 'A', ativo: true, pessoas: 0, veiculos: 0 },
      { id: 'd2', codigo: 'b', nome: 'B', ativo: false, pessoas: 0, veiculos: 0 },
    ]);
    expect(await carregarSetoresAtivos({ listar })).toEqual([{ id: 'd1', nome: 'A' }]);
    listar.mockRejectedValueOnce(new Error('fora do ar'));
    expect(await carregarSetoresAtivos({ listar })).toEqual([]);
  });
});

describe('opcoesDepartamento', () => {
  it('código como valor e nome como rótulo; falha vira lista vazia', async () => {
    const listar = vi
      .fn()
      .mockResolvedValueOnce([
        { id: 'd1', codigo: 'servicos', nome: 'Serviços', ativo: true, pessoas: 0, veiculos: 0 },
      ]);
    expect(await opcoesDepartamento({ listar })).toEqual([
      { valor: 'servicos', rotulo: 'Serviços' },
    ]);
    listar.mockRejectedValueOnce(new Error('fora do ar'));
    expect(await opcoesDepartamento({ listar })).toEqual([]);
  });
});
