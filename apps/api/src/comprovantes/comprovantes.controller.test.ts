import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppTeste, type AppTeste } from '../__fixtures__/app';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { ComprovantesRepositorioFalso } from '../__fixtures__/comprovantes';
import { ComprovantesRepositorio } from './comprovantes.repositorio';

describe('ComprovantesController (HTTP)', () => {
  let t: AppTeste;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await criarAppTeste({
      provedores: [[ComprovantesRepositorio, new ComprovantesRepositorioFalso()]],
    });
  });
  afterAll(() => t.app.close());

  it('POST /abastecimentos/comprovantes no formato do agente', async () => {
    const r = await http()
      .post('/abastecimentos/comprovantes')
      .set('Authorization', TOKEN_SERVICO)
      .set('Idempotency-Key', 'w3')
      .send({
        veiculo_id: VEICULOS.polo,
        condutor_id: PESSOAS.thiago,
        observacao: 'nota',
        litros: null,
        valor: null,
        km: null,
        foto: null,
        origem: 'whatsapp',
        id_mensagem: 'w3',
        atendimento_id: null,
      })
      .expect(201);
    expect(r.body).toMatchObject({
      observacao: 'nota',
      id_mensagem: 'w3',
      registrado_em: expect.any(String),
    });
    await http()
      .post('/abastecimentos/comprovantes')
      .set('Authorization', TOKEN_SERVICO)
      .send({ veiculo_id: VEICULOS.polo, condutor_id: PESSOAS.thiago, observacao: '' })
      .expect(400);
  });
});
