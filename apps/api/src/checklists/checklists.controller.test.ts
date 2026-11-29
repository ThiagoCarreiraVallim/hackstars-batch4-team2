import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fotoFalsa } from '../__fixtures__/armazenamento';
import { TOKEN_SERVICO, criarAppTeste, tokenPessoa, type AppTeste } from '../__fixtures__/app';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { ChecklistSemanalRepositorioFalso, agenteFalso } from '../__fixtures__/checklist-semanal';
import { ChecklistsRepositorioFalso } from '../__fixtures__/checklists';
import { ChecklistSemanalRepositorio } from './semanal/checklist-semanal.repositorio';
import { AGENTE } from './semanal/checklist-semanal.service';
import { ChecklistsRepositorio } from './checklists.repositorio';

describe('ChecklistsController (HTTP)', () => {
  let t: AppTeste;
  const repo = new ChecklistsRepositorioFalso();
  const semanalRepo = new ChecklistSemanalRepositorioFalso(repo);
  const agente = agenteFalso();
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await criarAppTeste({
      provedores: [
        [ChecklistsRepositorio, repo],
        [ChecklistSemanalRepositorio, semanalRepo],
        [AGENTE, agente],
      ],
      // sem prazo vencido que conte: as entregas deste teste (relógio real) são no prazo
      env: { CHECKLIST_POLITICA_INICIO: '2999-01-01' },
    });
  });
  afterAll(() => t.app.close());

  it('POST /checklists no formato do agente, com 5 fotos de ~1 MB em base64', async () => {
    const grande = 'x'.repeat(1024 * 1024);
    const fotos = await Promise.all(['f', 'ld', 'le', 't', 'p'].map((p) => fotoFalsa(p + grande)));
    const corpo = {
      veiculo_id: VEICULOS.strada,
      condutor_id: PESSOAS.maria,
      km: null,
      itens_nok: [],
      observacoes: null,
      fotos,
      origem: 'whatsapp',
      id_mensagem: 'w6',
      atendimento_id: null,
    };
    const r = await http()
      .post('/checklists')
      .set('Authorization', TOKEN_SERVICO)
      .set('Idempotency-Key', 'w6')
      .send(corpo)
      .expect(201);
    expect(r.body).toMatchObject({
      veiculo_id: VEICULOS.strada,
      condutor_id: PESSOAS.maria,
      realizado_em: expect.any(String),
      km: 31_780,
      itens_nok: [],
      revisao: 'pendente',
      liberacao: { cartao: 'liberado', prime: false },
    });
    expect(r.body.fotos.map((f: { posicao: string }) => f.posicao)).toEqual([
      'frente',
      'lateral_direita',
      'lateral_esquerda',
      'traseira',
      'painel_hodometro',
    ]);
    expect(r.body.fotos[0].validacao_ia).toBe('pendente');
    await http()
      .post('/checklists')
      .set('Authorization', TOKEN_SERVICO)
      .set('Idempotency-Key', 'w6')
      .send(corpo)
      .expect(200);
  });

  it('GET último do veículo (404 sem nenhum), fila da gestão e detalhe', async () => {
    const ultimo = await http()
      .get(`/veiculos/${VEICULOS.strada}/checklists/ultimo`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(ultimo.body.km).toBe(31_780);
    await http()
      .get(`/veiculos/${VEICULOS.uno}/checklists/ultimo`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(404);
    const fila = await http()
      .get('/checklists?revisao=pendente')
      .set('Authorization', tokenPessoa('sub-lucas', 'gestao_frota'))
      .expect(200);
    expect(fila.body).toHaveLength(1);
    await http()
      .get(`/checklists/${fila.body[0].id}`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
  });

  it('multipart: envia foto, baixa o arquivo; revisão aponta dano', async () => {
    const [ck] = repo.linhas;
    const foto = await http()
      .post(`/checklists/${ck!.id}/fotos`)
      .set('Authorization', TOKEN_SERVICO)
      .field('posicao', 'pneus')
      .attach('arquivo', Buffer.from('pneu-careca'), {
        filename: 'pneu.jpg',
        contentType: 'image/jpeg',
      })
      .expect(201);
    expect(foto.body).toMatchObject({
      posicao: 'pneus',
      validacao_ia: 'pendente',
      url: expect.stringContaining('/arquivo'),
    });
    const arquivo = await http().get(foto.body.url).set('Authorization', TOKEN_SERVICO).expect(200);
    expect(arquivo.headers['content-type']).toContain('image/jpeg');
    expect(Buffer.from(arquivo.body).toString()).toBe('pneu-careca');
    await http()
      .post(`/checklists/${ck!.id}/fotos`)
      .set('Authorization', TOKEN_SERVICO)
      .field('posicao', 'Pneus Dianteiros')
      .attach('arquivo', Buffer.from('x'), 'x.jpg')
      .expect(400);

    const r = await http()
      .patch(`/checklists/${ck!.id}/revisao`)
      .set('Authorization', tokenPessoa('sub-lucas', 'gestao_frota'))
      .send({
        situacao: 'aprovado',
        danos: [{ descricao: 'amassado no para-choque', posicao: 'traseira' }],
      })
      .expect(200);
    expect(r.body).toMatchObject({
      revisao: 'aprovado',
      revisado_por: 'sub-lucas',
      danos: [{ posicao: 'traseira' }],
    });
    await http()
      .patch(`/checklists/${ck!.id}/revisao`)
      .set('Authorization', TOKEN_SERVICO)
      .send({ situacao: 'talvez' })
      .expect(400);
  });

  it('GET /checklists/semana no formato do C2 (snake_case); filtro inválido = 400', async () => {
    const r = await http()
      .get(`/checklists/semana?veiculo_id=${VEICULOS.strada}`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body).toEqual([
      {
        veiculo_id: VEICULOS.strada,
        placa: 'SBR2C34',
        modelo: expect.any(String),
        departamento: null,
        usuarios: [],
        status: expect.stringMatching(/entregue|pendente|vence_24h/),
        prazo: expect.any(String),
        ultimo_checklist_em: expect.any(String),
        aprovacao_ate: null,
        checklist_id: expect.any(String),
        fotos_refazer: [],
        recusa: null,
      },
    ]);
    await http()
      .get('/checklists/semana?filial_id=x')
      .set('Authorization', TOKEN_SERVICO)
      .expect(400);
    // condutor sem vínculo de cadastro (sem condutor_id) não vê nada
    const condutor = await http()
      .get('/checklists/semana')
      .set('Authorization', tokenPessoa('sub-condutor', 'condutor'))
      .expect(200);
    expect(condutor.body).toEqual([]);
  });

  it('POST /checklists/:id/aprovar: 400 sem pessoa_id pelo serviço, 403 sem escopo, 409 fora', async () => {
    const [ck] = repo.linhas;
    await http()
      .post(`/checklists/${ck!.id}/aprovar`)
      .set('Authorization', TOKEN_SERVICO)
      .send({ origem: 'whatsapp' })
      .expect(400);
    await http()
      .post(`/checklists/${ck!.id}/aprovar`)
      .set('Authorization', tokenPessoa('sub-condutor', 'condutor'))
      .send({})
      .expect(403);
    const r = await http()
      .post(`/checklists/${ck!.id}/aprovar`)
      .set('Authorization', tokenPessoa('sub-lucas', 'gestao_frota'))
      .send({ observacao: 'ok' })
      .expect(409);
    expect(r.body.message).toBe('Checklist não está em aprovação.');
    // em aprovação → 200 com o formato do C2
    Object.assign(ck!, { prazoSituacao: 'em_aprovacao', aprovacaoAte: new Date() });
    const ok = await http()
      .post(`/checklists/${ck!.id}/aprovar`)
      .set('Authorization', tokenPessoa('sub-lucas', 'gestao_frota'))
      .send({})
      .expect(200);
    expect(ok.body).toMatchObject({
      id: ck!.id,
      veiculo_id: VEICULOS.strada,
      placa: 'SBR2C34',
      prazo_situacao: 'aprovado_gestor',
      aprovado_por: 'sub-lucas',
      aprovado_em: expect.any(String),
    });
    await http()
      .post(`/checklists/${ck!.id}/aprovar`)
      .set('Authorization', tokenPessoa('sub-lucas', 'gestao_frota'))
      .send({})
      .expect(200);
  });

  it('POST /checklists/:id/recusar: 400 sem motivo, 403 condutor/diretoria, 200 idempotente', async () => {
    const [ck] = repo.linhas;
    await http()
      .post(`/checklists/${ck!.id}/recusar`)
      .set('Authorization', tokenPessoa('sub-lucas', 'gestao_frota'))
      .send({ motivo: 'ruim' })
      .expect(400);
    for (const papel of ['condutor', 'diretoria']) {
      await http()
        .post(`/checklists/${ck!.id}/recusar`)
        .set('Authorization', tokenPessoa('sub-x', papel))
        .send({ motivo: 'Fotos borradas' })
        .expect(403);
    }
    const r = await http()
      .post(`/checklists/${ck!.id}/recusar`)
      .set('Authorization', tokenPessoa('sub-lucas', 'gestao_frota'))
      .send({ motivo: '  Fotos borradas  ' })
      .expect(200);
    expect(r.body).toMatchObject({
      id: ck!.id,
      veiculo_id: VEICULOS.strada,
      prazo_situacao: 'recusado',
      recusado_por: 'sub-lucas',
      motivo_recusa: 'Fotos borradas',
      recusado_em: expect.any(String),
    });
    const de_novo = await http()
      .post(`/checklists/${ck!.id}/recusar`)
      .set('Authorization', tokenPessoa('sub-lucas', 'gestao_frota'))
      .send({ motivo: 'Outro motivo' })
      .expect(200);
    expect(de_novo.body.motivo_recusa).toBe('Fotos borradas');
    // revisão R10 de um recusado = 409
    await http()
      .patch(`/checklists/${ck!.id}/revisao`)
      .set('Authorization', tokenPessoa('sub-lucas', 'gestao_frota'))
      .send({ situacao: 'aprovado', danos: [] })
      .expect(409);
  });
});
