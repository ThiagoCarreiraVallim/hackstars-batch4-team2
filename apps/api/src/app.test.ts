import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app';
import { HttpError } from './lib/errors';
import { AuthMiddleware } from './middlewares/auth.middleware';
import type { Usuario } from './repositories/usuario.repository';
import type { Veiculo } from './repositories/veiculo.repository';

const id = '3f2b8c1e-9d4a-4c55-8b1e-2a6f7d9c0e11';
const veiculo = { id, placa: 'ABC1D23' } as Veiculo;
const usuario = { id: 'u1', username: 'ana', papeis: [] } as unknown as Usuario;
const chamadas: unknown[][] = [];
const usuarioRepository = {
  listar: async (o: unknown) => (chamadas.push(['listar', o]), { itens: [usuario], total: 1 }),
  buscarPorId: async (x: string) => {
    if (x === 'nao-existe') throw new HttpError(404, 'Usuário não encontrado');
    return usuario;
  },
  criar: async () => usuario,
  atualizar: async (...a: unknown[]) => void chamadas.push(['atualizar', ...a]),
  definirSenha: async () => {},
  definirSuspenso: async () => {},
  definirPapeis: async () => {},
  excluir: async (...a: unknown[]) => void chamadas.push(['excluir', ...a]),
};
const app = createApp({
  veiculoRepository: {
    listar: async () => [veiculo],
    buscarPorId: async (x) => (x === id ? veiculo : null),
  },
  usuarioRepository,
  auditoriaRepository: { registrar: async () => {} },
  // aceita o token "admin"; qualquer outro é inválido
  auth: new AuthMiddleware(async (t) => {
    if (t !== 'admin') throw new Error('jwt');
    return { sub: 'adm', scopes: ['usuarios:gerir'], roles: [] };
  }),
});
let server: Server;
const url = () => `http://localhost:${(server.address() as AddressInfo).port}`;

beforeAll(
  () =>
    new Promise<void>((r) => {
      server = app.listen(0, () => r());
    }),
);
afterAll(() => new Promise<void>((r) => server.close(() => r())));

describe('API', () => {
  it('GET /health', async () => {
    const res = await fetch(`${url()}/health`);
    expect(await res.json()).toEqual({ status: 'ok' });
  });
  it('GET /veiculos', async () => {
    const res = await fetch(`${url()}/veiculos`);
    expect(await res.json()).toEqual([veiculo]);
  });
  it('GET /veiculos/:id existente', async () => {
    const res = await fetch(`${url()}/veiculos/${id}`);
    expect(res.status).toBe(200);
  });
  it('GET /veiculos/:id inexistente retorna 404', async () => {
    const res = await fetch(`${url()}/veiculos/00000000-0000-4000-8000-000000000000`);
    expect(res.status).toBe(404);
  });
  it('GET /veiculos/:id inválido retorna 400', async () => {
    const res = await fetch(`${url()}/veiculos/abc`);
    expect(res.status).toBe(400);
  });

  describe('/usuarios', () => {
    const admin = { authorization: 'Bearer admin', 'content-type': 'application/json' };
    const chamar = (caminho: string, init: RequestInit = {}) =>
      fetch(`${url()}${caminho}`, { ...init, headers: { ...admin, ...init.headers } });

    it('exige token', async () => {
      expect((await fetch(`${url()}/usuarios`)).status).toBe(401);
      const ruim = await fetch(`${url()}/usuarios`, { headers: { authorization: 'Bearer outro' } });
      expect(ruim.status).toBe(401);
    });
    it('lista com paginação padrão', async () => {
      const res = await chamar('/usuarios?busca=ana');
      expect(await res.json()).toEqual({ itens: [usuario], total: 1 });
      expect(chamadas.at(-1)).toEqual(['listar', { busca: 'ana', pagina: 1, porPagina: 20 }]);
    });
    it('rejeita paginação inválida', async () => {
      expect((await chamar('/usuarios?pagina=0')).status).toBe(400);
    });
    it('busca por id e devolve 404', async () => {
      expect((await chamar('/usuarios/u1')).status).toBe(200);
      expect((await chamar('/usuarios/nao-existe')).status).toBe(404);
    });
    it('cria com 201 e valida o corpo', async () => {
      const corpo = { username: 'ana', nome: 'Ana', senha: 'senha-forte-1', papeis: ['diretoria'] };
      const ok = await chamar('/usuarios', { method: 'POST', body: JSON.stringify(corpo) });
      expect(ok.status).toBe(201);
      const ruim = await chamar('/usuarios', {
        method: 'POST',
        body: JSON.stringify({ ...corpo, senha: '1' }),
      });
      expect(ruim.status).toBe(400);
      expect(((await ruim.json()) as { erro: string }).erro).toContain('senha');
    });
    it('responde 400 para JSON malformado', async () => {
      const res = await chamar('/usuarios', { method: 'POST', body: '{' });
      expect(res.status).toBe(400);
    });
    it('atualiza e exclui', async () => {
      const upd = await chamar('/usuarios/u1', {
        method: 'PATCH',
        body: JSON.stringify({ nome: 'Nova' }),
      });
      expect(upd.status).toBe(200);
      expect(chamadas).toContainEqual(['atualizar', 'u1', { nome: 'Nova', email: undefined }]);
      const del = await chamar('/usuarios/u1', { method: 'DELETE' });
      expect(del.status).toBe(204);
      expect(chamadas).toContainEqual(['excluir', 'u1']);
    });
  });
});
