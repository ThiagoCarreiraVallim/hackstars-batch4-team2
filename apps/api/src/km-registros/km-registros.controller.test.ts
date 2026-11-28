import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppTeste, type AppTeste } from '../__fixtures__/app';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { KmRegistrosRepositorioFalso } from '../__fixtures__/km';
import { KmRegistrosRepositorio } from './km-registros.repositorio';

describe('KmRegistrosController (HTTP)', () => {
  let t: AppTeste;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await criarAppTeste({
      provedores: [[KmRegistrosRepositorio, new KmRegistrosRepositorioFalso()]],
    });
  });
  afterAll(() => t.app.close());

  it('POST /km-registros no formato do agente', async () => {
    const corpo = {
      veiculo_id: VEICULOS.polo,
      condutor_id: PESSOAS.thiago,
      km: 18_300,
      fonte: 'texto',
      foto: null,
      origem: 'whatsapp',
      id_mensagem: 'w1',
      atendimento_id: null,
    };
    const r = await http()
      .post('/km-registros')
      .set('Authorization', TOKEN_SERVICO)
      .set('Idempotency-Key', 'w1')
      .send(corpo)
      .expect(201);
    expect(r.body).toMatchObject({
      veiculo_id: VEICULOS.polo,
      km: 18_300,
      fonte: 'texto',
      id_mensagem: 'w1',
      registrado_em: expect.any(String),
    });
    await http()
      .post('/km-registros')
      .set('Authorization', TOKEN_SERVICO)
      .send({ ...corpo, km: -1, id_mensagem: 'w9' })
      .expect(400);
  });
});
