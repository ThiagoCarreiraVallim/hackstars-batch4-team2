import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fotoFalsa } from '../__fixtures__/armazenamento';
import { TOKEN_SERVICO, criarAppTeste, type AppTeste } from '../__fixtures__/app';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { ChamadosRepositorioFalso } from '../__fixtures__/chamados';
import { ChamadosRepositorio } from './chamados.repositorio';

describe('ChamadosController (HTTP)', () => {
  let t: AppTeste;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await criarAppTeste({
      provedores: [[ChamadosRepositorio, new ChamadosRepositorioFalso()]],
    });
  });
  afterAll(() => t.app.close());

  it('POST no formato do agente (NovoChamado) e GET filtrado', async () => {
    const foto = await fotoFalsa();
    const corpo = {
      veiculo_id: VEICULOS.polo,
      aberto_por: PESSOAS.thiago,
      categoria: 'pneus',
      prioridade: 'alta',
      descricao: 'furou',
      foto,
      origem: 'whatsapp',
      id_mensagem: 'w2',
      atendimento_id: null,
    };
    const r = await http()
      .post('/chamados')
      .set('Authorization', TOKEN_SERVICO)
      .set('Idempotency-Key', 'w2')
      .send(corpo)
      .expect(201);
    expect(r.body).toMatchObject({
      aberto_por: PESSOAS.thiago,
      canal: 'whatsapp',
      status: 'aberto',
      tem_foto: true,
      aberto_em: expect.any(String),
    });
    await http()
      .post('/chamados')
      .set('Authorization', TOKEN_SERVICO)
      .set('Idempotency-Key', 'w2')
      .send(corpo)
      .expect(200);
    const lista = await http()
      .get(`/chamados?veiculo_id=${VEICULOS.polo}&aberto_por=${PESSOAS.thiago}`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(lista.body).toHaveLength(1);
  });

  it('foto com SHA-256 que não confere é 400', async () => {
    const foto = await fotoFalsa();
    await http()
      .post('/chamados')
      .set('Authorization', TOKEN_SERVICO)
      .send({
        aberto_por: PESSOAS.thiago,
        categoria: 'x',
        descricao: 'y',
        foto: { ...foto, sha256: 'f'.repeat(64) },
      })
      .expect(400);
  });
});
