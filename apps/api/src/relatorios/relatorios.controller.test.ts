import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { RelatoriosModule } from './relatorios.module';

describe('RelatoriosController (HTTP)', () => {
  let t: AppModulo;
  const auth = tokenPessoa('sub-1', 'gestao_frota');
  beforeAll(async () => {
    t = await criarAppModulo(RelatoriosModule, []);
  });
  afterAll(() => t.fechar());

  it('GET /relatorios/gastos em snake_case', async () => {
    const r = await t
      .http()
      .get('/relatorios/gastos?periodo=semana')
      .set('Authorization', auth)
      .expect(200);
    expect(r.body).toMatchObject({ periodo: 'semana', filial: null, simulado: true });
    expect(r.body.total.combustivel).toBeGreaterThan(0);
    expect(r.body.serie).toHaveLength(6);
  });
  it('GET /relatorios/filiais, /metas e /bloqueios', async () => {
    const f = await t
      .http()
      .get('/relatorios/filiais?filial=Sinop')
      .set('Authorization', auth)
      .expect(200);
    expect(f.body.filiais[0]).toMatchObject({ filial: 'Sinop' });
    expect(f.body.filiais[0]).toHaveProperty('custo_km');
    const m = await t.http().get('/relatorios/metas').set('Authorization', auth).expect(200);
    expect(m.body).toHaveProperty('checklist_em_dia.meta', 0.9);
    const b = await t
      .http()
      .get('/relatorios/bloqueios?periodo=ano')
      .set('Authorization', auth)
      .expect(200);
    expect(b.body).toHaveProperty('ainda_bloqueados');
    expect(b.body.por_motivo.length).toBeGreaterThan(0);
  });
  it('período inválido = 400; filial inexistente = 404', async () => {
    await t.http().get('/relatorios/gastos?periodo=decada').set('Authorization', auth).expect(400);
    await t.http().get('/relatorios/gastos?filial=Marte').set('Authorization', auth).expect(404);
  });
  it('exige painel:ler: sem token 401, condutor 403, token de serviço 403', async () => {
    await t.http().get('/relatorios/gastos').expect(401);
    await t
      .http()
      .get('/relatorios/gastos')
      .set('Authorization', tokenPessoa('sub-2', 'condutor'))
      .expect(403);
    await t.http().get('/relatorios/gastos').set('Authorization', TOKEN_SERVICO).expect(403);
  });
});
