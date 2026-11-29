// Teste HTTP do módulo (supertest + app completo com repositórios em memória):
// valida auth, snake_case na entrada e na saída, validação zod e códigos de status.
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppTeste, tokenPessoa, type AppTeste } from '../__fixtures__/app';
import { DEPTO_SERVICOS, FILIAL_SINOP, FILIAL_SORRISO, POLO, UNO } from '../__fixtures__/veiculos';

describe('VeiculosController (HTTP)', () => {
  let t: AppTeste;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await criarAppTeste();
    // C4: gestor de filial de Sinop (o JIT do teste não acha cadastro, então pré-cadastra)
    await t.usuarios.salvarDoLogto({
      logtoId: 'sub-filial',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      filialId: FILIAL_SINOP,
    });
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

  describe('escopo C4 (filial e setor do gestor)', () => {
    const OUTRO_SETOR = '7a000000-0000-4000-8000-0000000000d2';
    const placas = async (token: string, consulta = '') =>
      (await http().get(`/veiculos${consulta}`).set('Authorization', token).expect(200)).body.map(
        (v: { placa: string }) => v.placa,
      );

    beforeAll(async () => {
      // Sinop ganha um veículo de outro setor e um sem departamento
      t.veiculos.linhas.push(
        {
          ...structuredClone(POLO),
          id: 'c1000000-0000-4000-8000-000000000007',
          placa: 'AAA1A11',
          departamentoId: OUTRO_SETOR,
        },
        {
          ...structuredClone(POLO),
          id: 'c1000000-0000-4000-8000-000000000008',
          placa: 'AAA2A22',
          departamentoId: null,
        },
      );
      const gestor = await t.usuarios.salvarDoLogto({
        logtoId: 'sub-servicos',
        papel: 'gestor_filial',
        papeisLogto: ['gestor_filial'],
        filialId: FILIAL_SINOP,
      });
      t.usuarios.setores.set(gestor.id, [DEPTO_SERVICOS]);
    });

    it('gestor com setor Serviços: só Serviços e sem departamento da filial dele', async () => {
      const token = tokenPessoa('sub-servicos', 'gestor_filial');
      const vistas = await placas(token);
      expect(vistas).toEqual(expect.arrayContaining(['AAA2A22', 'RQP3E45']));
      expect(vistas).not.toContain('AAA1A11'); // outro setor
      expect(vistas).not.toContain(UNO.placa); // outra filial
      expect(await placas(token, `?filial_id=${FILIAL_SORRISO}`)).toEqual([]);
      expect(await placas(token, `?departamento_id=${OUTRO_SETOR}`)).toEqual([]);
      await http().get(`/veiculos/${UNO.id}`).set('Authorization', token).expect(404);
      await http()
        .get('/veiculos/c1000000-0000-4000-8000-000000000007')
        .set('Authorization', token)
        .expect(404);
      await http().get(`/veiculos/${POLO.id}`).set('Authorization', token).expect(200);
      await http().get(`/veiculos/placa/${UNO.placa}`).set('Authorization', token).expect(404);
    });

    it('gestor sem setores vê a filial inteira; sem filial, nada', async () => {
      const vistas = await placas(tokenPessoa('sub-filial', 'gestor_filial'));
      expect(vistas).toEqual(expect.arrayContaining(['AAA1A11', 'AAA2A22', 'RQP3E45']));
      expect(vistas).not.toContain(UNO.placa);
      expect(await placas(tokenPessoa('sub-sem-filial', 'gestor_filial'))).toEqual([]);
    });

    it('gestão de frota e token de serviço veem tudo', async () => {
      const todas = t.veiculos.linhas.length;
      expect(await placas(tokenPessoa('sub-frota', 'gestao_frota'))).toHaveLength(todas);
      expect(await placas(TOKEN_SERVICO)).toHaveLength(todas);
    });
  });
});
