import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppTeste, tokenPessoa, type AppTeste } from '../__fixtures__/app';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { UtilizacoesRepositorioFalso } from '../__fixtures__/utilizacoes';
import { FILIAL_SINOP } from '../__fixtures__/veiculos';
import { UtilizacoesRepositorio } from './utilizacoes.repositorio';

describe('UtilizacoesController e PossesController (HTTP)', () => {
  let t: AppTeste;
  const http = () => request(t.app.getHttpServer());
  const repo = new UtilizacoesRepositorioFalso();
  repo.nomes.set(PESSOAS.joao, 'João');

  beforeAll(async () => {
    t = await criarAppTeste({ provedores: [[UtilizacoesRepositorio, repo]] });
    await t.usuarios.salvarDoLogto({
      logtoId: 'sub-ana',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      filialId: FILIAL_SINOP,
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
    expect(abertas.body[0]).toMatchObject({ condutor_id: PESSOAS.joao, condutor_nome: 'João' });
    const lista = await http().get('/utilizacoes').set('Authorization', TOKEN_SERVICO).expect(200);
    expect(lista.body).toHaveLength(1);
  });

  it('C4 e permissão: área do veículo, só o próprio uso, fixo e CNH de quem recebe', async () => {
    const gestor = tokenPessoa('sub-ana', 'gestor_filial');
    const fora = '00000000-0000-4000-8000-000000000f0a';
    repo.areas.set(fora, { id: fora, filialId: 'outra-filial', departamentoId: null });
    await http()
      .post('/posses/passagem')
      .set('Authorization', gestor)
      .send({ veiculo_id: fora, para_condutor_id: PESSOAS.maria })
      .expect(404);
    const posses = await http().get('/posses').set('Authorization', gestor).expect(200);
    expect(posses.body.every((p: { veiculo_id: string }) => p.veiculo_id !== fora)).toBe(true);
    // sem filial no cadastro: não vê posse nenhuma
    const semArea = await http()
      .get('/posses')
      .set('Authorization', tokenPessoa('sub-sem-filial', 'gestor_filial'))
      .expect(200);
    expect(semArea.body).toEqual([]);

    await http()
      .post('/posses/passagem')
      .set('Authorization', gestor)
      .send({ veiculo_id: VEICULOS.polo, para_condutor_id: PESSOAS.maria, fixo: true })
      .expect(403);
    repo.condutores.set(PESSOAS.carlos, {
      id: PESSOAS.carlos,
      filialId: FILIAL_SINOP,
      departamentoId: null,
      ativo: true,
      cadastroBloqueado: false,
      cnhValidade: new Date('2020-01-01T00:00:00Z'),
    });
    const vencida = await http()
      .post('/posses/passagem')
      .set('Authorization', gestor)
      .send({ veiculo_id: VEICULOS.polo, para_condutor_id: PESSOAS.carlos })
      .expect(422);
    expect(vencida.body.message).toBe('A CNH de quem recebe está vencida.');

    // pessoa logada (gestor de filial) não registra o uso de outro condutor
    await http()
      .post('/utilizacoes')
      .set('Authorization', gestor)
      .send({
        veiculo_id: VEICULOS.polo,
        condutor_id: PESSOAS.thiago,
        tipo: 'retorno',
        km: 18_400,
        combustivel: '1/2',
      })
      .expect(403);
  });
});
