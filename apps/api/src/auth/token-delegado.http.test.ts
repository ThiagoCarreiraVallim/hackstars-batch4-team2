// POST /auth/token-delegado (#99) e o token delegado nas rotas normais, com o app inteiro.
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppTeste, tokenPessoa, type AppTeste } from '../__fixtures__/app';
import { FILIAL_SINOP, FILIAL_SORRISO } from '../__fixtures__/veiculos';

describe('token delegado (HTTP)', () => {
  let t: AppTeste;
  let gestorId: string;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await criarAppTeste();
    const gestor = await t.usuarios.salvarDoLogto({
      logtoId: 'sub-gestor-sinop',
      nome: 'Gestor Sinop',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      filialId: FILIAL_SINOP,
    });
    gestorId = gestor.id;
  });
  afterAll(() => t.app.close());

  const emitir = (authorization: string, corpo: object = { usuario_id: gestorId }) =>
    http().post('/auth/token-delegado').set('Authorization', authorization).send(corpo);

  it('só o token de serviço emite; corpo em snake_case', async () => {
    await emitir(tokenPessoa('sub-ana', 'gestao_frota')).expect(403);
    await emitir(TOKEN_SERVICO, { usuario_id: 'x' }).expect(400);
    const r = await emitir(TOKEN_SERVICO).expect(200);
    expect(r.body).toMatchObject({
      tipo: 'Bearer',
      expira_em_segundos: 900,
      usuario: { id: gestorId, papel: 'gestor_filial', filial_id: FILIAL_SINOP },
    });
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'agente.token_delegado', entidadeId: gestorId }),
    );
  });

  it('o token delegado não emite outro token delegado', async () => {
    const { body } = await emitir(TOKEN_SERVICO).expect(200);
    await emitir(`Bearer ${body.token}`).expect(403);
  });

  it('gestor de filial com token delegado não vê outra filial nas rotas normais', async () => {
    const { body } = await emitir(TOKEN_SERVICO).expect(200);
    const bearer = `Bearer ${body.token}`;
    const me = await http().get('/me').set('Authorization', bearer).expect(200);
    expect(me.body).toMatchObject({
      tipo: 'pessoa',
      logto_id: 'sub-gestor-sinop',
      filial_id: FILIAL_SINOP,
      delegado: true,
    });
    const todos = await http().get('/veiculos').set('Authorization', bearer).expect(200);
    expect(todos.body.length).toBeGreaterThan(0);
    expect(todos.body.every((v: { filial_id: string }) => v.filial_id === FILIAL_SINOP)).toBe(true);
    const sorriso = await http()
      .get(`/veiculos?filial_id=${FILIAL_SORRISO}`)
      .set('Authorization', bearer)
      .expect(200);
    expect(sorriso.body).toEqual([]);
  });

  it('token delegado adulterado = 401', async () => {
    const { body } = await emitir(TOKEN_SERVICO).expect(200);
    const [h, p, s] = (body.token as string).split('.');
    const adulterado = `${h}.${p}.${s!.slice(0, -2)}xx`;
    await http().get('/me').set('Authorization', `Bearer ${adulterado}`).expect(401);
  });
});
