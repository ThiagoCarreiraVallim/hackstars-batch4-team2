import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppTeste, type AppTeste } from '../__fixtures__/app';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { ConsultasAgenteRepositorioFalso } from '../__fixtures__/consultas';
import { ConsultasAgenteRepositorio } from './consultas-agente.repositorio';

describe('Consultas do agente (HTTP)', () => {
  let t: AppTeste;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await criarAppTeste({
      provedores: [[ConsultasAgenteRepositorio, new ConsultasAgenteRepositorioFalso()]],
    });
  });
  afterAll(() => t.app.close());

  it('GET /veiculos/:id/abastecimentos?desde= no formato Abastecimento', async () => {
    const r = await http()
      .get(`/veiculos/${VEICULOS.polo}/abastecimentos?desde=2026-11-01`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body[0]).toMatchObject({
      veiculo_id: VEICULOS.polo,
      data: '2026-11-28T12:12:00.000Z',
      litros: 60,
      status: 'recusado',
      motivo_recusa: expect.any(String),
      codigo_bloqueio: 'capacidade_tanque',
      mensagem_prime: 'TRANSACAO NEGADA',
    });
    await http()
      .get(`/veiculos/${VEICULOS.polo}/abastecimentos?desde=ontem`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(400);
    await http().get('/veiculos/x/abastecimentos').set('Authorization', TOKEN_SERVICO).expect(400);
  });

  it('GET /veiculos/:id/revisoes com data AAAA-MM-DD', async () => {
    const r = await http()
      .get(`/veiculos/${VEICULOS.polo}/revisoes`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body[0]).toMatchObject({
      km_previsto: 20_000,
      data_prevista: '2026-12-15',
      realizada: false,
    });
  });

  it('GET /multas?condutor_id= com valor numérico', async () => {
    const r = await http()
      .get(`/multas?condutor_id=${PESSOAS.joao}`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body[0]).toMatchObject({
      valor: 130.16,
      prazo_recurso: '2026-12-20',
      status: 'recebida',
    });
    await http().get('/multas').expect(401);
  });
});
