import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, type AppModulo } from '../__fixtures__/modulo';
import { OrcamentosModule } from './orcamentos.module';
import { OrcamentosRepositorio } from './orcamentos.repositorio';

describe('OrcamentosController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    listar: vi
      .fn()
      .mockResolvedValue([
        {
          id: 'o1',
          area: 'Serviços',
          categoria: 'locacao_automovel',
          origem: 'locadora',
          competencia: '2026-10',
          previsto: 100,
          realizado: 90,
        },
      ]),
    porId: vi.fn().mockResolvedValue(null),
    salvar: vi.fn(async (d) => ({ id: 'o2', ...d })),
    atualizar: vi.fn(),
  };

  beforeAll(async () => {
    t = await criarAppModulo(OrcamentosModule, [[OrcamentosRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('lista, resume e valida', async () => {
    await t
      .http()
      .get('/orcamentos?ano=2026&origem=locadora')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    const r = await t
      .http()
      .get('/orcamentos/resumo?agrupar=origem')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body.total).toMatchObject({
      previsto: 100,
      realizado: 90,
      dentro_da_meta: true,
      percentual_apurado: 0.9,
    });
    expect(r.body.grupos[0]).toMatchObject({ chave: 'locadora', origem: 'locadora' });
    await t
      .http()
      .get('/orcamentos?categoria=pizza')
      .set('Authorization', TOKEN_SERVICO)
      .expect(400);
  });

  it('POST upsert e PATCH 404', async () => {
    await t
      .http()
      .post('/orcamentos')
      .set('Authorization', TOKEN_SERVICO)
      .send({
        filial_id: '7a000000-0000-4000-8000-000000000001',
        centro_custo_id: 'e2000000-0000-4000-8000-000000000006',
        categoria: 'arla',
        origem: 'financeiro_local',
        competencia: '2026-11',
        previsto: 50,
      })
      .expect(201);
    expect(repo.salvar).toHaveBeenCalledWith(
      expect.objectContaining({
        competencia: new Date('2026-11-01T00:00:00Z'),
        origem: 'financeiro_local',
      }),
      'servico',
      expect.any(Date),
    );
    await t
      .http()
      .patch('/orcamentos/00000000-0000-4000-8000-000000000001')
      .set('Authorization', TOKEN_SERVICO)
      .send({ realizado: 10 })
      .expect(404);
  });
});
