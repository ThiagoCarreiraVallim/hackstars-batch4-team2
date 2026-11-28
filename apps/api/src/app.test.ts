import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppTeste, tokenPessoa, type AppTeste } from './__fixtures__/app';

describe('app (HTTP)', () => {
  let t: AppTeste;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await criarAppTeste();
  });
  afterAll(() => t.app.close());

  it('GET /saude é público', async () => {
    const r = await http().get('/saude').expect(200);
    expect(r.body).toEqual({ status: 'ok', banco: 'ok' });
  });

  it('Swagger em /docs e /docs/json', async () => {
    await http().get('/docs').expect(200);
    const r = await http().get('/docs/json').expect(200);
    expect(r.body.paths).toHaveProperty('/veiculos');
    expect(r.body.paths).toHaveProperty('/me');
  });

  it('GET /me: 401 sem token, token inválido, serviço e pessoa (JIT)', async () => {
    await http().get('/me').expect(401);
    await http().get('/me').set('Authorization', 'Bearer lixo').expect(401);
    const servico = await http().get('/me').set('Authorization', TOKEN_SERVICO).expect(200);
    expect(servico.body).toMatchObject({ tipo: 'servico', usuario_id: null });
    const pessoa = await http()
      .get('/me')
      .set('Authorization', tokenPessoa('sub-lucas', 'gestao_frota'))
      .expect(200);
    expect(pessoa.body).toMatchObject({
      tipo: 'pessoa',
      logto_id: 'sub-lucas',
      papel: 'gestao_frota',
    });
  });

  it('POST /auth/sincronizar sem M2M responde 503', async () => {
    await http().post('/auth/sincronizar').set('Authorization', TOKEN_SERVICO).expect(503);
  });

  it('CORS libera a origem do web', async () => {
    const r = await http().get('/saude').set('Origin', 'http://localhost:3000').expect(200);
    expect(r.headers['access-control-allow-origin']).toBe('http://localhost:3000');
  });
});
