import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppTeste, tokenPessoa, type AppTeste } from '../__fixtures__/app';
import { AtendimentosRepositorioFalso } from '../__fixtures__/atendimentos';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { AtendimentosRepositorio } from './atendimentos.repositorio';

describe('AtendimentosController (HTTP)', () => {
  let t: AppTeste;
  const repo = new AtendimentosRepositorioFalso();
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await criarAppTeste({ provedores: [[AtendimentosRepositorio, repo]] });
  });
  afterAll(() => t.app.close());

  it('POST abre com 201; mesma Idempotency-Key devolve 200 e a mesma OS', async () => {
    const corpo = { pessoa_id: PESSOAS.thiago, veiculo_id: VEICULOS.polo, canal: 'whatsapp' };
    const r1 = await http()
      .post('/atendimentos')
      .set('Authorization', TOKEN_SERVICO)
      .set('Idempotency-Key', 'wamid.1')
      .send({ ...corpo, id_mensagem: 'wamid.1' })
      .expect(201);
    expect(r1.body).toMatchObject({
      codigo: expect.stringMatching(/^OS-\d{8}-0001$/),
      pessoa_id: PESSOAS.thiago,
      situacao: 'aberto',
      prioridade: 'media',
      id_mensagem: 'wamid.1',
      aberto_em: expect.any(String),
    });
    const r2 = await http()
      .post('/atendimentos')
      .set('Authorization', TOKEN_SERVICO)
      .set('Idempotency-Key', 'wamid.1')
      .send(corpo)
      .expect(200);
    expect(r2.body.id).toBe(r1.body.id);
    expect(r2.headers['idempotent-replayed']).toBe('true');
  });

  it('POST sem chave de idempotência é 400', async () => {
    const r = await http()
      .post('/atendimentos')
      .set('Authorization', TOKEN_SERVICO)
      .send({ pessoa_id: PESSOAS.thiago })
      .expect(400);
    expect(r.body.erros[0].campo).toBe('id_mensagem');
  });

  it('PATCH muda situação e prioridade; GET lista e detalhe', async () => {
    const [os] = repo.linhas;
    const r = await http()
      .patch(`/atendimentos/${os!.id}`)
      .set('Authorization', TOKEN_SERVICO)
      .send({ situacao: 'encaminhado', prioridade: 'alta', resumo: 'cartão travado' })
      .expect(200);
    expect(r.body).toMatchObject({ situacao: 'encaminhado', prioridade: 'alta' });
    await http()
      .patch(`/atendimentos/${os!.id}`)
      .set('Authorization', TOKEN_SERVICO)
      .send({ situacao: 'fechado' })
      .expect(400);

    const lista = await http()
      .get('/atendimentos?situacao=encaminhado')
      .set('Authorization', tokenPessoa('sub-ana', 'gestor_filial'))
      .expect(200);
    expect(lista.body).toHaveLength(1);
    const detalhe = await http()
      .get(`/atendimentos/${os!.id}`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(detalhe.body.vinculados).toEqual({
      chamados: [],
      checklists: [],
      utilizacoes: [],
      registros_km: [],
      comprovantes: [],
    });
    await http().get('/atendimentos/x').set('Authorization', TOKEN_SERVICO).expect(400);
  });
});
