import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppTeste, tokenPessoa, type AppTeste } from '../__fixtures__/app';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { UtilizacoesRepositorioFalso } from '../__fixtures__/utilizacoes';
import { UtilizacoesRepositorio } from './utilizacoes.repositorio';

describe('UtilizacoesController e PossesController (HTTP)', () => {
  let t: AppTeste;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await criarAppTeste({
      provedores: [[UtilizacoesRepositorio, new UtilizacoesRepositorioFalso()]],
    });
  });
  afterAll(() => t.app.close());

  it('POST /utilizacoes no formato do agente (NovaUtilizacao)', async () => {
    const r = await http()
      .post('/utilizacoes')
      .set('Authorization', TOKEN_SERVICO)
      .set('Idempotency-Key', 'w3')
      .send({
        veiculo_id: VEICULOS.polo,
        condutor_id: PESSOAS.thiago,
        tipo: 'saida',
        km: 18_300,
        combustivel: 'C',
        itinerario: 'Sinop → Cláudia',
        finalidade: 'entrega de peça',
        passageiros: 1,
        origem: 'whatsapp',
        id_mensagem: 'w3',
        atendimento_id: null,
      })
      .expect(201);
    expect(r.body).toMatchObject({
      tipo: 'saida',
      km: 18_300,
      combustivel: 'C',
      id_mensagem: 'w3',
      registrado_em: expect.any(String),
      posse: { condutor_id: PESSOAS.thiago, fim: null },
    });
    await http()
      .post('/utilizacoes')
      .set('Authorization', TOKEN_SERVICO)
      .send({
        veiculo_id: VEICULOS.polo,
        condutor_id: PESSOAS.thiago,
        tipo: 'saida',
        km: 1,
        combustivel: 'C',
      })
      .expect(400);
    await http()
      .post('/utilizacoes')
      .set('Authorization', TOKEN_SERVICO)
      .send({
        veiculo_id: VEICULOS.polo,
        condutor_id: PESSOAS.thiago,
        tipo: 'saida',
        km: 1,
        combustivel: 'cheio',
      })
      .expect(400);
  });

  it('POST /posses/passagem e GET /posses?abertas=true', async () => {
    const r = await http()
      .post('/posses/passagem')
      .set('Authorization', tokenPessoa('sub-ana', 'gestor_filial'))
      .send({ veiculo_id: VEICULOS.polo, para_condutor_id: PESSOAS.joao, km: 18_310 })
      .expect(200);
    expect(r.body).toMatchObject({
      encerrada: { condutor_id: PESSOAS.thiago },
      aberta: { condutor_id: PESSOAS.joao },
      motivo: 'Veículo passado a outro condutor.',
    });
    const abertas = await http()
      .get(`/posses?veiculo_id=${VEICULOS.polo}&abertas=true`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(abertas.body).toHaveLength(1);
    const lista = await http().get('/utilizacoes').set('Authorization', TOKEN_SERVICO).expect(200);
    expect(lista.body).toHaveLength(1);
  });
});
