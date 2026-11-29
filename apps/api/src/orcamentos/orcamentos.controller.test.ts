import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { OrcamentosModule } from './orcamentos.module';
import { OrcamentosRepositorio } from './orcamentos.repositorio';

const FILIAL_GESTOR = '7a000000-0000-4000-8000-000000000001';
const OUTRA_FILIAL = '7a000000-0000-4000-8000-000000000002';

describe('OrcamentosController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    listar: vi.fn(),
    porId: vi.fn().mockResolvedValue(null),
    salvar: vi.fn(async (d) => ({ id: 'o2', ...d })),
    atualizar: vi.fn(),
  };

  beforeAll(async () => {
    t = await criarAppModulo(OrcamentosModule, [[OrcamentosRepositorio, repo]]);
    await t.usuarios.salvarDoLogto({
      logtoId: 'sub-gf',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      filialId: FILIAL_GESTOR,
    });
  });
  beforeEach(() =>
    repo.listar.mockReset().mockResolvedValue([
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
  );
  afterAll(() => t.fechar());

  it('lista, resume e valida com painel:ler', async () => {
    const frota = tokenPessoa('sub-frota', 'gestao_frota');
    await t
      .http()
      .get('/orcamentos?ano=2026&origem=locadora&de_mes=2026-10')
      .set('Authorization', frota)
      .expect(200);
    expect(repo.listar).toHaveBeenCalledWith(
      expect.objectContaining({ deMes: new Date('2026-10-01T00:00:00Z'), origem: 'locadora' }),
    );
    const r = await t
      .http()
      .get('/orcamentos/resumo?agrupar=origem')
      .set('Authorization', frota)
      .expect(200);
    expect(r.body.total).toMatchObject({
      previsto: 100,
      realizado: 90,
      dentro_da_meta: true,
      percentual_apurado: 0.9,
    });
    expect(r.body.grupos[0]).toMatchObject({ chave: 'locadora', origem: 'locadora' });
    await t.http().get('/orcamentos?categoria=pizza').set('Authorization', frota).expect(400);
    await t
      .http()
      .get('/orcamentos/resumo')
      .set('Authorization', tokenPessoa('sub-c', 'condutor'))
      .expect(403);
  });

  it('gestor de filial só vê a filial dele (C4)', async () => {
    const gestor = tokenPessoa('sub-gf', 'gestor_filial');
    await t.http().get('/orcamentos/resumo').set('Authorization', gestor).expect(200);
    expect(repo.listar.mock.calls[0]![0].restricao).toMatchObject({
      filialIds: [FILIAL_GESTOR],
      vazio: false,
    });
    await t
      .http()
      .get(`/orcamentos?filial_id=${OUTRA_FILIAL}`)
      .set('Authorization', gestor)
      .expect(200);
    expect(repo.listar.mock.calls[1]![0].restricao).toMatchObject({ vazio: true });
  });

  it('#127: lançar e ajustar orçamento é do gestor de frota (antes do financeiro)', async () => {
    const corpo = {
      filial_id: FILIAL_GESTOR,
      centro_custo_id: 'e2000000-0000-4000-8000-000000000006',
      categoria: 'arla',
      origem: 'financeiro_local',
      competencia: '2026-11',
      previsto: 50,
    };
    for (const papel of ['gestor_filial', 'diretoria', 'condutor', 'financeiro']) {
      const quem = tokenPessoa(`sub-${papel}`, papel);
      await t.http().post('/orcamentos').set('Authorization', quem).send(corpo).expect(403);
      await t
        .http()
        .patch('/orcamentos/00000000-0000-4000-8000-000000000001')
        .set('Authorization', quem)
        .send({ realizado: 10 })
        .expect(403);
    }
    await t
      .http()
      .post('/orcamentos')
      .set('Authorization', tokenPessoa('sub-frota', 'gestao_frota'))
      .send(corpo)
      .expect(201);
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
