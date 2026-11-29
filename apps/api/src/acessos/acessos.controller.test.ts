import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AcessosRepositorioFalso, FILIAL_A, LogtoFalso, pessoa } from '../__fixtures__/acessos';
import { configTeste } from '../__fixtures__/config';
import { criarAppModulo, type AppModulo } from '../__fixtures__/modulo';
import { UsuariosRepositorioFalso } from '../__fixtures__/usuarios';
import { LogtoManagement } from '../auth/logto-management';
import { UsuariosRepositorio } from '../auth/usuarios.repositorio';
import { CONFIG } from '../core/tokens';
import { AcessosModule } from './acessos.module';
import { AcessosRepositorio } from './acessos.repositorio';

const JOAO = 'c0000000-0000-4000-8000-000000000001';
const CHAVE = 'chave-do-webhook';
const FROTA = 'Bearer jwt:sub-ana:gestao_frota';

describe('AcessosController (HTTP)', () => {
  let t: AppModulo;
  const repo = new AcessosRepositorioFalso();
  const logto = new LogtoFalso();
  const usuarios = new UsuariosRepositorioFalso();

  beforeAll(async () => {
    repo.pessoas.push(pessoa({ pessoaId: JOAO, filialId: FILIAL_A, logtoId: 'logto-1' }));
    t = await criarAppModulo(AcessosModule, [
      [AcessosRepositorio, repo],
      [LogtoManagement, logto.management],
      [UsuariosRepositorio, usuarios],
      [CONFIG, configTeste({ NODE_ENV: 'test', LOGTO_WEBHOOK_SIGNING_KEY: CHAVE })],
    ]);
  });
  afterAll(() => t.fechar());

  it('POST /auth/identificar é pública e responde em snake_case', async () => {
    const r = await t.http().post('/auth/identificar').send({ celular: '(65) 99999-0001' });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ situacao: 'ok', login_hint: 'p_c0000000000040008000000000000001' });
    expect((await t.http().post('/auth/identificar').send({ celular: '65' })).status).toBe(400);
  });

  it('GET /acessos exige acessos:resetar', async () => {
    const sem = await t.http().get('/acessos').set('authorization', 'Bearer jwt:sub-x:condutor');
    expect(sem.status).toBe(403);
    // #127: a diretoria não troca a senha de ninguém
    for (const quem of ['Bearer jwt:sub-d:diretoria', 'Bearer jwt:sub-ti:admin_ti']) {
      expect((await t.http().get('/acessos').set('authorization', quem)).status).toBe(403);
      expect(
        (await t.http().post(`/acessos/${JOAO}/reset`).set('authorization', quem)).status,
      ).toBe(403);
    }
    const r = await t.http().get('/acessos').set('authorization', FROTA);
    expect(r.status).toBe(200);
    expect(r.body.itens[0]).toMatchObject({ pessoa_id: JOAO, situacao: 'ativo', voce: false });
  });

  it('POST /acessos/:id/reset devolve a senha com Cache-Control: no-store', async () => {
    const r = await t.http().post(`/acessos/${JOAO}/reset`).set('authorization', FROTA);
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body.senha_temporaria).toMatch(/^\d{6}$/);
    expect(r.body.desbloqueio_imediato).toBe(true);
  });

  it('com trocar_senha, só GET /me e POST /me/senha respondem', async () => {
    const auth = 'Bearer jwt:sub-temp:gestao_frota';
    await usuarios.salvarDoLogto({ logtoId: 'sub-temp', papeisLogto: [], trocarSenha: true });
    logto.usuarios.push({
      id: 'sub-temp',
      username: 'p_temp',
      name: 'Temp',
      primaryEmail: null,
      primaryPhone: null,
      senha: '123456',
    });
    const bloqueada = await t.http().get('/acessos').set('authorization', auth);
    expect(bloqueada.status).toBe(403);
    expect(bloqueada.body.codigo).toBe('troca_de_senha_obrigatoria');
    const me = await t.http().get('/me').set('authorization', auth);
    expect(me.body.trocar_senha).toBe(true);
    const troca = await t
      .http()
      .post('/me/senha')
      .set('authorization', auth)
      .send({ nova_senha: 'caminhao-azul-77' });
    expect(troca.status).toBe(204);
  });

  it('POST /auth/eventos-logto confere a assinatura do corpo cru', async () => {
    const corpo = JSON.stringify({ event: 'PostSignIn', userId: 'logto-1' });
    const assinatura = createHmac('sha256', CHAVE).update(corpo).digest('hex');
    const ok = await t
      .http()
      .post('/auth/eventos-logto')
      .set('content-type', 'application/json')
      .set('logto-signature-sha-256', assinatura)
      .send(corpo);
    expect(ok.status).toBe(204);
    const ruim = await t
      .http()
      .post('/auth/eventos-logto')
      .set('content-type', 'application/json')
      .set('logto-signature-sha-256', 'ab'.repeat(32))
      .send(corpo);
    expect(ruim.status).toBe(401);
  });
});
