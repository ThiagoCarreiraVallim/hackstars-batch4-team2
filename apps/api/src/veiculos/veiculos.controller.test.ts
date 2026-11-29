// Teste HTTP do módulo (supertest + app completo com repositórios em memória):
// valida auth, snake_case na entrada e na saída, validação zod e códigos de status.
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppTeste, tokenPessoa, type AppTeste } from '../__fixtures__/app';
import { DEPTO_SERVICOS, FILIAL_SINOP, POLO } from '../__fixtures__/veiculos';

describe('VeiculosController (HTTP)', () => {
  let t: AppTeste;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await criarAppTeste();
  });
  afterAll(() => t.app.close());

  it('exige token', async () => {
    await http().get('/veiculos').expect(401);
  });

  it('lista em snake_case com filtro filial_id (contrato do agente)', async () => {
    const r = await http()
      .get(`/veiculos?filial_id=${FILIAL_SINOP}`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body).toHaveLength(1);
    expect(r.body[0]).toMatchObject({
      placa: 'RQP3E45',
      filial_id: FILIAL_SINOP,
      km_atual: 18_240,
      capacidade_tanque_l: 52,
      contrato: 'localiza',
      cartao: { final: '5093', status: 'liberado', motivo: null },
    });
  });

  it('prime.codigo só com o escopo dados_pessoais:ler (serviço e gestor de filial não veem)', async () => {
    const lista = async (token: string) =>
      (
        await http()
          .get(`/veiculos?filial_id=${FILIAL_SINOP}`)
          .set('Authorization', token)
          .expect(200)
      ).body[0].prime;
    expect(await lista(TOKEN_SERVICO)).toMatchObject({ codigo: null, unidade: 'SIN01' });
    expect((await lista(tokenPessoa('sub-filial', 'gestor_filial'))).codigo).toBeNull();
    expect((await lista(tokenPessoa('sub-frota', 'gestao_frota'))).codigo).toBe(5);
    const detalhe = await http()
      .get(`/veiculos/${POLO.id}`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(detalhe.body.prime.codigo).toBeNull();
  });

  it('filtro inválido vira 400 com o campo', async () => {
    const r = await http()
      .get('/veiculos?situacao=voando')
      .set('Authorization', TOKEN_SERVICO)
      .expect(400);
    expect(r.body.erros[0].campo).toBe('situacao');
  });

  it('busca por placa (normalizada) e por id', async () => {
    await http().get('/veiculos/placa/rqp-3e45').set('Authorization', TOKEN_SERVICO).expect(200);
    await http().get('/veiculos/placa/ZZZ9Z99').set('Authorization', TOKEN_SERVICO).expect(404);
    await http().get(`/veiculos/${POLO.id}`).set('Authorization', TOKEN_SERVICO).expect(200);
    await http().get('/veiculos/nao-e-uuid').set('Authorization', TOKEN_SERVICO).expect(400);
  });

  it('cria com corpo em snake_case e audita com o sub do Logto', async () => {
    const r = await http()
      .post('/veiculos')
      .set('Authorization', tokenPessoa('sub-ana'))
      .send({
        placa: 'abc-1d23',
        marca: 'Renault',
        modelo: 'Oroch',
        ano: 2025,
        filial_id: FILIAL_SINOP,
        departamento_id: DEPTO_SERVICOS,
        capacidade_tanque_l: 45,
        contrato: 'localiza',
      })
      .expect(201);
    expect(r.body).toMatchObject({ placa: 'ABC1D23', km_atual: 0, situacao: 'ativo' });
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'veiculo.criado', atorId: 'sub-ana' }),
    );
    expect(t.usuarios.linhas.map((u) => u.logtoId)).toContain('sub-ana');
  });

  it('PATCH valida e não reseta campos', async () => {
    await http()
      .patch(`/veiculos/${POLO.id}`)
      .set('Authorization', TOKEN_SERVICO)
      .send({})
      .expect(400);
    const r = await http()
      .patch(`/veiculos/${POLO.id}`)
      .set('Authorization', TOKEN_SERVICO)
      .send({ cartao_status: 'bloqueado', cartao_motivo: 'checklist semanal vencido' })
      .expect(200);
    expect(r.body).toMatchObject({
      situacao: 'ativo',
      km_atual: 18_240,
      cartao: { status: 'bloqueado', motivo: 'checklist semanal vencido' },
    });
  });
});
