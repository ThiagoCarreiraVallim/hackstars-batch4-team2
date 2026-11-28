import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, type AppModulo } from '../__fixtures__/modulo';
import { ManutencaoModule } from './manutencao.module';
import { ManutencaoRepositorio } from './manutencao.repositorio';

const V = 'c1000000-0000-4000-8000-000000000005';
const AGORA = new Date('2026-11-28T15:00:00Z');

describe('ManutencaoController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    veiculo: vi.fn(async (id: string) => (id === V ? { id, filialId: 'f1' } : null)),
    ordens: vi.fn().mockResolvedValue([]),
    ordemPorId: vi.fn().mockResolvedValue(null),
    criarOrdem: vi.fn(async (d) => ({
      id: 'o1',
      codigo: 'OS-20261128-0001',
      situacao: 'aberta',
      ...d,
      prazo: d.prazo ?? null,
    })),
    atualizarOrdem: vi.fn(),
    manutencoes: vi.fn().mockResolvedValue([]),
    manutencaoPorId: vi.fn().mockResolvedValue(null),
    criarManutencao: vi.fn(async (d) => ({ id: 'm1', ...d })),
    atualizarManutencao: vi.fn(),
    revisoes: vi.fn().mockResolvedValue([]),
    revisaoPorId: vi.fn().mockResolvedValue(null),
    criarRevisao: vi.fn(async (d) => ({
      id: 'r1',
      kmAtual: 0,
      ...d,
      dataPrevista: d.dataPrevista ?? null,
      kmPrevisto: d.kmPrevisto ?? null,
    })),
    atualizarRevisao: vi.fn(),
  };

  beforeAll(async () => {
    t = await criarAppModulo(ManutencaoModule, [[ManutencaoRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('ordens de serviço: cria com prazo AAAA-MM-DD e valida', async () => {
    const r = await t
      .http()
      .post('/ordens-servico')
      .set('Authorization', TOKEN_SERVICO)
      .send({
        tipo: 'manutencao',
        titulo: 'Pneu',
        veiculo_id: V,
        prazo: '2026-12-01',
        valor_previsto: 800,
      })
      .expect(201);
    expect(r.body).toMatchObject({
      codigo: 'OS-20261128-0001',
      prazo: '2026-12-01',
      filial_id: 'f1',
    });
    await t
      .http()
      .post('/ordens-servico')
      .set('Authorization', TOKEN_SERVICO)
      .send({ tipo: 'x' })
      .expect(400);
    await t
      .http()
      .get('/ordens-servico?situacao=aberta')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    await t
      .http()
      .get('/ordens-servico/00000000-0000-4000-8000-000000000001')
      .set('Authorization', TOKEN_SERVICO)
      .expect(404);
  });

  it('manutenções e revisões', async () => {
    await t
      .http()
      .post('/manutencoes')
      .set('Authorization', TOKEN_SERVICO)
      .send({
        veiculo_id: V,
        tipo: 'preventiva',
        descricao: 'Óleo',
        custo: 350,
        data: '2026-11-20',
      })
      .expect(201);
    await t
      .http()
      .get('/manutencoes?tipo=preventiva')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    await t
      .http()
      .post('/revisoes-programadas')
      .set('Authorization', TOKEN_SERVICO)
      .send({ veiculo_id: V, descricao: 'R' })
      .expect(400);
    const r = await t
      .http()
      .post('/revisoes-programadas')
      .set('Authorization', TOKEN_SERVICO)
      .send({ veiculo_id: V, descricao: 'Revisão 20 mil', km_previsto: 20_000 })
      .expect(201);
    expect(r.body.vencimento).toMatchObject({ situacao: 'em_dia', km_restante: 20_000 });
    await t
      .http()
      .get('/revisoes-programadas?vencimento=alerta&realizada=false')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(AGORA).toBeInstanceOf(Date);
  });
});
