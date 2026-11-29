// Teste HTTP do módulo (supertest + app completo com repositórios em memória):
// valida auth, snake_case na entrada e na saída, validação zod e códigos de status.
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppTeste, tokenPessoa, type AppTeste } from '../__fixtures__/app';
import { DEPTO_SERVICOS, FILIAL_SINOP, POLO, UNO } from '../__fixtures__/veiculos';

describe('VeiculosController (HTTP)', () => {
  let t: AppTeste;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await criarAppTeste();
    // gestor de filial já conhecido: filial Sinop e o setor Serviços (usuario_departamentos)
    const gil = await t.usuarios.salvarDoLogto({
      logtoId: 'sub-filial',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      filialId: FILIAL_SINOP,
    });
    t.usuarios.departamentos.set(gil.id, [DEPTO_SERVICOS]);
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

  describe('escopo por setor (C4)', () => {
    const gestor = tokenPessoa('sub-filial', 'gestor_filial');
    const OUTRO_SETOR = '7a000000-0000-4000-8000-0000000000d2';

    it('gestor de filial com setor vê só a filial e o setor dele', async () => {
      const r = await http().get('/veiculos').set('Authorization', gestor).expect(200);
      const placas = r.body.map((v: { placa: string }) => v.placa);
      expect(placas).toContain('RQP3E45');
      expect(placas).not.toContain('SBU5F67'); // outra filial
      // filtro fora do escopo: lista vazia, sem 403
      const fora = await http()
        .get(`/veiculos?filial_id=${UNO.filialId}`)
        .set('Authorization', gestor)
        .expect(200);
      expect(fora.body).toEqual([]);
    });

    it('detalhe e placa fora do escopo dão 404; dentro, 200', async () => {
      await http().get(`/veiculos/${POLO.id}`).set('Authorization', gestor).expect(200);
      await http().get('/veiculos/placa/RQP3E45').set('Authorization', gestor).expect(200);
      await http().get(`/veiculos/${UNO.id}`).set('Authorization', gestor).expect(404);
      await http().get('/veiculos/placa/SBU5F67').set('Authorization', gestor).expect(404);

      t.veiculos.linhas.push({
        ...structuredClone(POLO),
        id: 'c1000000-0000-4000-8000-000000000009',
        placa: 'CCC3C33',
        departamentoId: OUTRO_SETOR,
      });
      await http()
        .get('/veiculos/c1000000-0000-4000-8000-000000000009')
        .set('Authorization', gestor)
        .expect(404);
      await http()
        .get('/veiculos/c1000000-0000-4000-8000-000000000009')
        .set('Authorization', tokenPessoa('sub-frota', 'gestao_frota'))
        .expect(200);
    });

    it('gestão de frota e token de serviço veem tudo', async () => {
      for (const auth of [tokenPessoa('sub-frota', 'gestao_frota'), TOKEN_SERVICO]) {
        const r = await http().get('/veiculos').set('Authorization', auth).expect(200);
        expect(r.body.length).toBeGreaterThanOrEqual(2);
      }
    });
  });
});
