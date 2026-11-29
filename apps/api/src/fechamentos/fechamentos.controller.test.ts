import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { FechamentosModule } from './fechamentos.module';
import { FechamentosRepositorio } from './fechamentos.repositorio';

const F1 = '7a000000-0000-4000-8000-000000000001';

describe('FechamentosController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    filiais: vi
      .fn()
      .mockResolvedValue([
        { id: F1, nome: 'AMZ Sinop', cidade: 'Sinop', empresaId: null, empresa: null },
      ]),
    prime: vi.fn().mockResolvedValue([{ filialId: F1, valor: 500, abastecimentos: 3 }]),
    orcamento: vi.fn().mockResolvedValue([]),
    registros: vi.fn().mockResolvedValue([]),
    salvar: vi.fn(async (r) => ({ ...r, id: 'r1', enviadoEm: null })),
  };

  beforeAll(async () => {
    t = await criarAppModulo(FechamentosModule, [[FechamentosRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('GET /fechamentos para quem gera ou aprova; gestor de filial 403', async () => {
    const r = await t
      .http()
      .get('/fechamentos?mes=2026-10')
      .set('Authorization', tokenPessoa('sub-dir', 'diretoria'))
      .expect(200);
    expect(r.body).toMatchObject({ mes: '2026-10', resumo: { filiais: 1 } });
    expect(r.body.filiais[0]).toMatchObject({
      filial: 'Sinop',
      situacao: 'pronto',
      total_prime: 500,
    });
    await t
      .http()
      .get('/fechamentos')
      .set('Authorization', tokenPessoa('sub-gf', 'gestor_filial'))
      .expect(403);
    await t.http().get('/fechamentos').set('Authorization', TOKEN_SERVICO).expect(403);
  });

  it('POST fechar (fechamento:gerar) e reabrir (fechamento:aprovar)', async () => {
    const corpo = { mes: '2026-10', filial_id: F1 };
    await t
      .http()
      .post('/fechamentos/fechar')
      .set('Authorization', tokenPessoa('sub-dir', 'diretoria'))
      .send(corpo)
      .expect(403);
    const f = await t
      .http()
      .post('/fechamentos/fechar')
      .set('Authorization', tokenPessoa('sub-frota', 'gestao_frota'))
      .send(corpo)
      .expect(200);
    expect(f.body).toMatchObject({ situacao: 'assinado', hash_confere: true });
    expect(f.body.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'fechamento.fechado', atorId: 'sub-frota' }),
    );

    await t
      .http()
      .post('/fechamentos/reabrir')
      .set('Authorization', tokenPessoa('sub-frota', 'gestao_frota'))
      .send({ ...corpo, motivo: 'Nota corrigida' })
      .expect(403);
    await t
      .http()
      .post('/fechamentos/reabrir')
      .set('Authorization', tokenPessoa('sub-fin', 'financeiro'))
      .send(corpo)
      .expect(400);
    const salvo = await repo.salvar.mock.results[0]!.value;
    repo.registros.mockResolvedValue([salvo]);
    const r = await t
      .http()
      .post('/fechamentos/reabrir')
      .set('Authorization', tokenPessoa('sub-fin', 'financeiro'))
      .send({ ...corpo, motivo: 'Nota corrigida' })
      .expect(200);
    expect(r.body).toMatchObject({ situacao: 'em_revisao', reaberto: true });
    expect(t.auditoria.registrar).toHaveBeenLastCalledWith(
      expect.objectContaining({ acao: 'fechamento.reaberto', atorId: 'sub-fin' }),
    );
  });
});
