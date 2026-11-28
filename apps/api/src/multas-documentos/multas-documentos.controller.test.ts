import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, type AppModulo } from '../__fixtures__/modulo';
import { MultasDocumentosModule } from './multas-documentos.module';
import { MultasDocumentosRepositorio } from './multas-documentos.repositorio';

const V = 'c1000000-0000-4000-8000-000000000005';

describe('MultasDocumentosController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    multas: vi.fn().mockResolvedValue([
      {
        id: 'm1',
        veiculoId: V,
        condutorId: null,
        dataInfracao: new Date('2026-11-01T10:00:00Z'),
        descricao: 'x',
        valor: 10,
        prazoRecurso: new Date('2026-12-01T00:00:00Z'),
        prazoIndicacao: null,
        status: 'recebida',
      },
    ]),
    multaPorId: vi.fn().mockResolvedValue(null),
    criarMulta: vi.fn(async (d) => ({ id: 'm2', ...d, prazoRecurso: null, prazoIndicacao: null })),
    atualizarMulta: vi.fn(),
    documentos: vi.fn().mockResolvedValue([]),
    documentoPorId: vi.fn().mockResolvedValue(null),
    criarDocumento: vi.fn(async (d) => ({ id: 'd1', ...d, vencimento: d.vencimento ?? null })),
    atualizarDocumento: vi.fn(),
  };

  beforeAll(async () => {
    t = await criarAppModulo(MultasDocumentosModule, [[MultasDocumentosRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('GET /multas/gestao com prazo em AAAA-MM-DD', async () => {
    const r = await t
      .http()
      .get(`/multas/gestao?veiculo_id=${V}`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body[0]).toMatchObject({
      veiculo_id: V,
      prazo_recurso: '2026-12-01',
      status: 'recebida',
      valor: 10,
    });
    await t
      .http()
      .get('/multas/gestao?status=perdoada')
      .set('Authorization', TOKEN_SERVICO)
      .expect(400);
    await t
      .http()
      .get('/multas/00000000-0000-4000-8000-000000000001')
      .set('Authorization', TOKEN_SERVICO)
      .expect(404);
  });

  it('cadastra multa e documento com validação', async () => {
    await t
      .http()
      .post('/multas')
      .set('Authorization', TOKEN_SERVICO)
      .send({
        veiculo_id: V,
        data_infracao: '2026-11-20T10:00:00-04:00',
        descricao: 'Avanço de sinal',
        valor: 293.47,
        prazo_indicacao: '2026-12-05',
      })
      .expect(201);
    await t
      .http()
      .post('/documentos')
      .set('Authorization', TOKEN_SERVICO)
      .send({ tipo: 'crlv' })
      .expect(400);
    const d = await t
      .http()
      .post('/documentos')
      .set('Authorization', TOKEN_SERVICO)
      .send({ tipo: 'crlv', veiculo_id: V, vencimento: '2027-03-31' })
      .expect(201);
    expect(d.body).toMatchObject({ vencimento: '2027-03-31', prazo_envio_dias: 30 });
    await t
      .http()
      .get('/documentos?vencimento=alerta')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
  });
});
