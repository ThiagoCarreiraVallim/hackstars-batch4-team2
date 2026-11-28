import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fotoFalsa } from '../__fixtures__/armazenamento';
import { TOKEN_SERVICO, criarAppTeste, tokenPessoa, type AppTeste } from '../__fixtures__/app';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { ChecklistsRepositorioFalso } from '../__fixtures__/checklists';
import { ChecklistsRepositorio } from './checklists.repositorio';

describe('ChecklistsController (HTTP)', () => {
  let t: AppTeste;
  const repo = new ChecklistsRepositorioFalso();
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await criarAppTeste({ provedores: [[ChecklistsRepositorio, repo]] });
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
});
