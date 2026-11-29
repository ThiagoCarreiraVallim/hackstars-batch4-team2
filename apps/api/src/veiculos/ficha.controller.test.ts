// HTTP das rotas da ficha (F01): escopos, snake_case, multipart do CRLV e ordem das rotas.
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ArmazenamentoMemoria } from '../__fixtures__/armazenamento';
import { FichaVeiculoRepositorioFalso, PESSOA_A, PESSOA_B } from '../__fixtures__/ficha-veiculo';
import { TOKEN_SERVICO, criarAppModulo, type AppModulo } from '../__fixtures__/modulo';
import { FILIAL_SINOP, POLO, VeiculosRepositorioFalso } from '../__fixtures__/veiculos';
import { Armazenamento } from '../armazenamento/armazenamento';
import { FichaVeiculoRepositorio } from './ficha.repositorio';
import { VeiculosModule } from './veiculos.module';
import { VeiculosRepositorio } from './veiculos.repositorio';

const FROTA = 'jwt:sub-frota:gestao_frota';
const FILIAL = 'jwt:sub-filial:gestor_filial';
const bearer = (t: string) => `Bearer ${t}`;

describe('FichaVeiculoController (HTTP)', () => {
  let t: AppModulo;
  let repo: FichaVeiculoRepositorioFalso;

  beforeAll(async () => {
    repo = new FichaVeiculoRepositorioFalso();
    t = await criarAppModulo(VeiculosModule, [
      [FichaVeiculoRepositorio, repo],
      [VeiculosRepositorio, new VeiculosRepositorioFalso()],
      [Armazenamento, new ArmazenamentoMemoria()],
    ]);
    // gestor de filial de Sinop, a filial do Polo (C4: sem filial ele não vê nada)
    await t.usuarios.salvarDoLogto({
      logtoId: 'sub-filial',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      filialId: FILIAL_SINOP,
    });
  });
  afterAll(() => t.fechar());

  it('GET /veiculos/gestao responde antes de /veiculos/:id, em snake_case', async () => {
    const r = await t
      .http()
      .get('/veiculos/gestao?situacao=ativo')
      .set('Authorization', bearer(FILIAL))
      .expect(200);
    expect(r.body[0]).toMatchObject({
      placa: POLO.placa,
      km_atual: 18_240,
      cartao_status: 'liberado',
      revisao: { km_alvo: expect.any(Number), falta_km: expect.any(Number), estimado: true },
      crlv: { situacao: 'sem_documento', situacao_vencimento: 'sem_documento' },
    });
    await t.http().get('/veiculos/gestao').set('Authorization', TOKEN_SERVICO).expect(403);
    await t
      .http()
      .get('/veiculos/gestao?situacao=x')
      .set('Authorization', bearer(FILIAL))
      .expect(400);
  });

  it('ficha, condutores e linha do tempo; id inválido = 400 e inexistente = 404', async () => {
    const f = await t.http().get(`/veiculos/${POLO.id}/ficha`).set('Authorization', bearer(FILIAL));
    expect(f.status).toBe(200);
    expect(f.body).toHaveProperty('km_no_mes');
    expect(f.body).toHaveProperty('gasto_combustivel_mes');
    const c = await t
      .http()
      .get(`/veiculos/${POLO.id}/condutores`)
      .set('Authorization', bearer(FILIAL))
      .expect(200);
    expect(c.body[0]).toMatchObject({ pessoa_id: PESSOA_A, telefones: ['(65) •••••-0001'] });
    const l = await t
      .http()
      .get(`/veiculos/${POLO.id}/linha-do-tempo?limite=2`)
      .set('Authorization', bearer(FILIAL))
      .expect(200);
    expect(l.body).toHaveLength(2);
    await t
      .http()
      .get('/veiculos/nao-e-uuid/ficha')
      .set('Authorization', bearer(FILIAL))
      .expect(400);
    await t
      .http()
      .get('/veiculos/00000000-0000-4000-8000-000000000000/ficha')
      .set('Authorization', bearer(FILIAL))
      .expect(404);
  });

  it('PUT condutores: gestor de filial = 403; corpo validado; gestão de frota troca', async () => {
    const url = `/veiculos/${POLO.id}/condutores`;
    const corpo = { condutor_ids: [PESSOA_A, PESSOA_B], principal_id: PESSOA_B };
    await t.http().put(url).set('Authorization', bearer(FILIAL)).send(corpo).expect(403);
    await t
      .http()
      .put(url)
      .set('Authorization', bearer(FROTA))
      .send({ condutor_ids: [PESSOA_A, PESSOA_A] })
      .expect(400);
    await t
      .http()
      .put(url)
      .set('Authorization', bearer(FROTA))
      .send({ condutor_ids: [PESSOA_A], principal_id: PESSOA_B })
      .expect(400);
    const r = await t.http().put(url).set('Authorization', bearer(FROTA)).send(corpo).expect(200);
    expect(r.body.find((p: { principal: boolean }) => p.principal).pessoa_id).toBe(PESSOA_B);
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'veiculo.condutores_alterados', atorId: 'sub-frota' }),
    );
  });

  it('CRLV: envio multipart, liberação e download pelo condutor vinculado', async () => {
    const base = `/veiculos/${POLO.id}/crlv`;
    const conteudo = Buffer.from('%PDF-1.4 simulado');
    const sha256 = createHash('sha256').update(conteudo).digest('hex');
    await t
      .http()
      .post(`${base}/liberar`)
      .set('Authorization', bearer(FROTA))
      .send({ liberado: true })
      .expect(422);
    await t
      .http()
      .post(base)
      .set('Authorization', bearer(FILIAL))
      .attach('arquivo', conteudo, { filename: 'crlv.pdf', contentType: 'application/pdf' })
      .field('vencimento', '2027-10-31')
      .expect(403);
    await t
      .http()
      .post(base)
      .set('Authorization', bearer(FROTA))
      .attach('arquivo', conteudo, { filename: 'crlv.pdf', contentType: 'application/pdf' })
      .expect(400);
    const enviado = await t
      .http()
      .post(base)
      .set('Authorization', bearer(FROTA))
      .attach('arquivo', conteudo, { filename: 'crlv.pdf', contentType: 'application/pdf' })
      .field('vencimento', '2027-10-31')
      .field('sha256', sha256)
      .expect(201);
    expect(enviado.body).toMatchObject({ sha256, liberado: false, vencimento: '2027-10-31' });

    const condutor = bearer(`jwt:sub-cond:condutor`);
    await t.http().get(`${base}/arquivo`).set('Authorization', condutor).expect(404);
    await t
      .http()
      .post(`${base}/liberar`)
      .set('Authorization', bearer(FROTA))
      .send({ liberado: true })
      .expect(200);
    const meta = await t.http().get(base).set('Authorization', bearer(FROTA)).expect(200);
    expect(meta.body).toMatchObject({ liberado: true, mimetype: 'application/pdf' });
    // #127: o gestor de departamento (e a diretoria) não baixa o CRLV
    for (const quem of [FILIAL, 'jwt:sub-dir:diretoria']) {
      await t.http().get(base).set('Authorization', bearer(quem)).expect(404);
      await t.http().get(`${base}/arquivo`).set('Authorization', bearer(quem)).expect(404);
    }
    const arquivo = await t.http().get(`${base}/arquivo`).set('Authorization', bearer(FROTA));
    expect(arquivo.status).toBe(200);
    expect(arquivo.headers['content-type']).toContain('application/pdf');
    expect(arquivo.headers['content-disposition']).toBe(
      `attachment; filename="CRLV-${POLO.placa}.pdf"`,
    );
  });

  it('intervalos de revisão: leitura com veiculos:ler e gravação com veiculos:editar', async () => {
    const corpo = { marca: 'Fiat', modelo: 'Uno', intervalo_km: 7_500 };
    await t
      .http()
      .put('/intervalos-revisao')
      .set('Authorization', bearer(FILIAL))
      .send(corpo)
      .expect(403);
    await t
      .http()
      .put('/intervalos-revisao')
      .set('Authorization', bearer(FROTA))
      .send({ ...corpo, intervalo_km: 500 })
      .expect(400);
    await t
      .http()
      .put('/intervalos-revisao')
      .set('Authorization', bearer(FROTA))
      .send(corpo)
      .expect(200);
    const r = await t
      .http()
      .get('/intervalos-revisao')
      .set('Authorization', bearer(FILIAL))
      .expect(200);
    expect(r.body[0]).toMatchObject({ marca: 'Fiat', intervalo_km: 7_500 });
  });
});
