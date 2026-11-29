// Teste HTTP de /usuarios (supertest + app completo, Logto em memória): escopo
// usuarios:gerir, snake_case na entrada e na saída, validação zod e códigos de status.
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppTeste, tokenPessoa, type AppTeste } from '../__fixtures__/app';

// #127: usuários, Logto e integrações (antes do admin_ti) ficam com o gestor de frota
const ADMIN = tokenPessoa('admin1', 'gestao_frota');

describe('GestaoUsuariosController (HTTP)', () => {
  let t: AppTeste;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await criarAppTeste();
  });
  beforeEach(() => {
    t.gestaoUsuarios.usuarios.splice(0);
    t.gestaoUsuarios.semear(
      { id: 'admin1', username: 'admin', nome: 'Admin', papeis: ['gestao_frota'] },
      {
        id: 'u2',
        username: 'joao',
        nome: 'João',
        papeis: ['condutor'],
        ultimoAcessoEm: new Date('2026-11-20T10:00:00Z'),
      },
    );
  });
  afterAll(() => t.app.close());

  it('exige token e o escopo usuarios:gerir', async () => {
    await http().get('/usuarios').expect(401);
    for (const papel of ['condutor', 'gestor_filial', 'diretoria', 'admin_ti']) {
      await http().get('/usuarios').set('Authorization', tokenPessoa('g1', papel)).expect(403);
    }
    // o agente (token de serviço) não gere usuários
    await http().get('/usuarios').set('Authorization', TOKEN_SERVICO).expect(403);
  });

  it('lista em snake_case com busca e paginação (por_pagina)', async () => {
    const r = await http()
      .get('/usuarios?busca=jo&pagina=1&por_pagina=10')
      .set('Authorization', ADMIN)
      .expect(200);
    expect(r.body).toEqual({
      total: 1,
      itens: [
        {
          id: 'u2',
          username: 'joao',
          nome: 'João',
          email: null,
          telefone: null,
          suspenso: false,
          papeis: ['condutor'],
          ultimo_acesso_em: '2026-11-20T10:00:00.000Z',
          criado_em: '2026-11-01T12:00:00.000Z',
        },
      ],
    });
  });

  it('valida a consulta', async () => {
    const r = await http().get('/usuarios?por_pagina=500').set('Authorization', ADMIN).expect(400);
    expect(r.body.erros[0].campo).toBe('por_pagina');
  });

  it('busca por id (404 e id inválido)', async () => {
    await http().get('/usuarios/u2').set('Authorization', ADMIN).expect(200);
    await http().get('/usuarios/nao-existe').set('Authorization', ADMIN).expect(404);
    await http().get('/usuarios/a%20b').set('Authorization', ADMIN).expect(400);
  });

  it('cria (201), audita com o sub do Logto e não devolve a senha', async () => {
    const r = await http()
      .post('/usuarios')
      .set('Authorization', ADMIN)
      .send({ username: 'maria', nome: 'Maria', senha: 'senha-forte-1', papeis: ['gestao_frota'] })
      .expect(201);
    expect(r.body).toMatchObject({ username: 'maria', papeis: ['gestao_frota'], suspenso: false });
    expect(JSON.stringify(r.body)).not.toContain('senha');
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'usuario.criado', atorId: 'admin1', entidade: 'usuario' }),
    );
  });

  it('cria: corpo inválido e username repetido', async () => {
    const r = await http()
      .post('/usuarios')
      .set('Authorization', ADMIN)
      .send({ username: '1x', nome: '', senha: 'curta', papeis: ['rei'] })
      .expect(400);
    expect(r.body.erros.map((e: { campo: string }) => e.campo)).toEqual(
      expect.arrayContaining(['username', 'nome', 'senha', 'papeis.0']),
    );
    await http()
      .post('/usuarios')
      .set('Authorization', ADMIN)
      .send({ username: 'joao', nome: 'Outro', senha: 'senha-forte-1' })
      .expect(409);
  });

  it('PATCH altera e suspende; corpo vazio é 400', async () => {
    const r = await http()
      .patch('/usuarios/u2')
      .set('Authorization', ADMIN)
      .send({ email: 'joao@frota.local', suspenso: true, papeis: ['gestor_filial'] })
      .expect(200);
    expect(r.body).toMatchObject({
      email: 'joao@frota.local',
      suspenso: true,
      papeis: ['gestor_filial'],
    });
    await http().patch('/usuarios/u2').set('Authorization', ADMIN).send({}).expect(400);
  });

  it('PATCH com o WhatsApp do agente: valida E.164 e devolve mascarado', async () => {
    const r = await http()
      .patch('/usuarios/u2')
      .set('Authorization', ADMIN)
      .send({ telefone: '(66) 99999-0001' })
      .expect(200);
    expect(r.body.telefone).toBe('(66) •••••-0001');
    const invalido = await http()
      .patch('/usuarios/u2')
      .set('Authorization', ADMIN)
      .send({ telefone: '12' })
      .expect(400);
    expect(invalido.body.erros[0].campo).toBe('telefone');
    const removido = await http()
      .patch('/usuarios/u2')
      .set('Authorization', ADMIN)
      .send({ telefone: null })
      .expect(200);
    expect(removido.body.telefone).toBeNull();
  });

  it('PATCH na própria conta: não suspende (409)', async () => {
    const r = await http()
      .patch('/usuarios/admin1')
      .set('Authorization', ADMIN)
      .send({ suspenso: true })
      .expect(409);
    expect(r.body.message).toMatch(/suspender/);
  });

  it('DELETE exclui (204) e não exclui a si mesmo', async () => {
    await http().delete('/usuarios/admin1').set('Authorization', ADMIN).expect(409);
    await http().delete('/usuarios/u2').set('Authorization', ADMIN).expect(204);
    await http().get('/usuarios/u2').set('Authorization', ADMIN).expect(404);
  });
});

describe('/usuarios com AUTH_DISABLED=1 (sessão simulada do web)', () => {
  it('aceita sem token como o usuário de desenvolvimento', async () => {
    const t = await criarAppTeste({ env: { AUTH_DISABLED: '1' } });
    try {
      await request(t.app.getHttpServer()).get('/usuarios').expect(200);
      await request(t.app.getHttpServer())
        .post('/usuarios')
        .send({ username: 'dev_criou', nome: 'Dev', senha: 'senha-forte-1' })
        .expect(201);
      expect(t.auditoria.registrar).toHaveBeenCalledWith(
        expect.objectContaining({ acao: 'usuario.criado', atorId: 'dev' }),
      );
    } finally {
      await t.app.close();
    }
  });
});
