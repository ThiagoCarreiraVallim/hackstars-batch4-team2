import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { AbastecimentosModule } from './abastecimentos.module';
import { AbastecimentosRepositorio } from './abastecimentos.repositorio';

describe('AbastecimentosController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    listar: vi.fn().mockResolvedValue([
      {
        id: 'ab000000-0000-4000-8000-000000000001',
        veiculoId: 'c1000000-0000-4000-8000-000000000005',
        placa: 'RQP3E45',
        codigoBloqueio: 'capacidade_tanque',
        status: 'recusado',
        ocorridoEm: new Date('2026-11-27T10:00:00Z'),
      },
    ]),
    paraConsumo: vi.fn().mockResolvedValue([]),
    regrasAtivas: vi.fn().mockResolvedValue([]),
  };

  beforeAll(async () => {
    t = await criarAppModulo(AbastecimentosModule, [[AbastecimentosRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('GET /abastecimentos com filtros em snake_case', async () => {
    const r = await t
      .http()
      .get(
        '/abastecimentos?status=recusado&codigo_bloqueio=capacidade_tanque&desde=2026-11-01&ate=2026-11-30',
      )
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body[0]).toMatchObject({
      codigo_bloqueio: 'capacidade_tanque',
      veiculo_id: expect.any(String),
    });
    expect(repo.listar).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'recusado',
        codigoBloqueio: 'capacidade_tanque',
        desde: new Date('2026-11-01T00:00:00Z'),
        limite: 500,
      }),
      expect.objectContaining({ vazio: false }),
    );
  });

  it('filtro por posto (Prime) em snake_case', async () => {
    await t
      .http()
      .get('/abastecimentos?posto_id=c9b00000-0000-4000-8000-000000000001')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(repo.listar).toHaveBeenLastCalledWith(
      expect.objectContaining({ postoId: 'c9b00000-0000-4000-8000-000000000001' }),
      expect.anything(),
    );
    await t
      .http()
      .get('/abastecimentos?posto_id=x')
      .set('Authorization', TOKEN_SERVICO)
      .expect(400);
  });

  it('período invertido e status inválido = 400', async () => {
    const r = await t
      .http()
      .get('/abastecimentos?desde=2026-11-30&ate=2026-11-01')
      .set('Authorization', TOKEN_SERVICO)
      .expect(400);
    expect(r.body.erros[0].campo).toBe('ate');
    await t
      .http()
      .get('/abastecimentos?status=talvez')
      .set('Authorization', TOKEN_SERVICO)
      .expect(400);
  });

  it('#127: extrato só para quem tem abastecimentos:ler; a diretoria vê o consumo (custo por km)', async () => {
    const diretoria = tokenPessoa('sub-dir', 'diretoria');
    const r = await t.http().get('/abastecimentos').set('Authorization', diretoria).expect(403);
    expect(r.body.message).toContain('abastecimentos:ler');
    await t.http().get('/abastecimentos/consumo').set('Authorization', diretoria).expect(200);
    for (const papel of ['gestao_frota', 'condutor']) {
      await t
        .http()
        .get('/abastecimentos')
        .set('Authorization', tokenPessoa(`sub-${papel}`, papel))
        .expect(200);
    }
  });

  it('GET /abastecimentos/consumo', async () => {
    const r = await t
      .http()
      .get('/abastecimentos/consumo')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body).toEqual([]);
  });
});
