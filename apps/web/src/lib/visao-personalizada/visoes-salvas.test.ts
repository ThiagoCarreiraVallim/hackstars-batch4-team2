import { describe, expect, it, vi } from 'vitest';
import { configTeste } from './__fixtures__/dados';
import {
  ApiError,
  VisoesSalvasApi,
  VisoesSalvasMemoria,
  nomeAutomatico,
  type VisaoSalva,
} from './visoes-salvas';

const config = configTeste();
const corpo = {
  id: 'v1',
  nome: 'Diesel',
  config,
  criado_em: '2026-01-01T00:00:00.000Z',
  atualizado_em: '2026-01-02T00:00:00.000Z',
};

function api(resposta: () => Response | Promise<Response>) {
  const http = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => resposta());
  return { http, api: new VisoesSalvasApi('http://api', async () => 'tk', http as never) };
}

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

describe('VisoesSalvasApi', () => {
  it('lista, cria, atualiza e apaga com token, em snake_case validado', async () => {
    const { api: a, http } = api(() => json([corpo]));
    expect(await a.listar()).toEqual([
      { id: 'v1', nome: 'Diesel', config, atualizadoEm: '2026-01-02T00:00:00.000Z' },
    ]);
    expect(http).toHaveBeenCalledWith(
      'http://api/visoes-salvas',
      expect.objectContaining({ method: 'GET', headers: { authorization: 'Bearer tk' } }),
    );
    http.mockImplementation(async () => json(corpo, 201));
    expect((await a.criar('Diesel', config)).id).toBe('v1');
    expect(JSON.parse(String(http.mock.calls.at(-1)![1].body))).toEqual({ nome: 'Diesel', config });
    await a.atualizar('v/1', { nome: 'X' });
    expect(http.mock.calls.at(-1)![0]).toBe('http://api/visoes-salvas/v%2F1');
    http.mockImplementation(async () => new Response(null, { status: 204 }));
    await a.apagar('v1');
    expect(http.mock.calls.at(-1)![1].method).toBe('DELETE');
  });

  it('erros da API viram ApiError com a mensagem; rede fora → 502; resposta fora do schema falha', async () => {
    const { api: a } = api(() => json({ message: 'Já existe uma visão com esse nome.' }, 409));
    await expect(a.criar('x', config)).rejects.toMatchObject({
      status: 409,
      message: 'Já existe uma visão com esse nome.',
    });
    const { api: semRede } = api(() => Promise.reject(new Error('ECONNREFUSED')));
    await expect(semRede.listar()).rejects.toMatchObject({ status: 502 });
    const { api: ruim } = api(() => json([{ id: 1 }]));
    await expect(ruim.listar()).rejects.toThrow();
    const { api: semCorpo } = api(() => new Response('x', { status: 500 }));
    await expect(semCorpo.listar()).rejects.toMatchObject({ message: 'Falha na API (500)' });
  });
});

describe('VisoesSalvasMemoria', () => {
  it('mesmas regras da API: nome único sem caixa, 50 por pessoa, só o dono', async () => {
    const loja = new Map<string, VisaoSalva[]>();
    let t = 0;
    const agora = () => new Date(Date.UTC(2026, 0, 1, 0, 0, t++));
    const ana = new VisoesSalvasMemoria('ana', agora, loja);
    const a = await ana.criar('Diesel', config);
    await ana.criar('Outra', config);
    expect((await ana.listar()).map((v) => v.nome)).toEqual(['Outra', 'Diesel']);
    await expect(ana.criar('DIESEL', config)).rejects.toMatchObject({ status: 409 });
    await ana.atualizar(a.id, { nome: 'Diesel 2' });
    expect((await ana.listar())[0]!.nome).toBe('Diesel 2');
    await expect(ana.atualizar(a.id, { nome: 'outra' })).rejects.toMatchObject({ status: 409 });
    await expect(ana.atualizar('x', {})).rejects.toBeInstanceOf(ApiError);
    expect(await new VisoesSalvasMemoria('paulo', agora, loja).listar()).toEqual([]);
    await ana.apagar(a.id);
    await expect(ana.apagar(a.id)).rejects.toMatchObject({ status: 404 });
    for (let i = 0; i < 49; i++) await ana.criar(`V${i}`, config);
    await expect(ana.criar('A mais', config)).rejects.toMatchObject({ status: 422 });
  });

  it('usa a loja do módulo por padrão', async () => {
    const m = new VisoesSalvasMemoria(`teste-${Math.random()}`);
    await m.criar('X', config);
    expect(await m.listar()).toHaveLength(1);
  });
});

describe('nomeAutomatico', () => {
  it('"Visão N" com o primeiro N livre', () => {
    expect(nomeAutomatico([])).toBe('Visão 1');
    expect(nomeAutomatico([{ nome: 'A' }, { nome: 'visão 3' }])).toBe('Visão 4');
  });
});
