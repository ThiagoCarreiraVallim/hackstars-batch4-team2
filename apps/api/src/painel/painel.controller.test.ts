import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, type AppModulo } from '../__fixtures__/modulo';
import { AbastecimentosRepositorio } from '../abastecimentos/abastecimentos.repositorio';
import { PainelModule } from './painel.module';
import { PainelRepositorio } from './painel.repositorio';

describe('PainelController (HTTP)', () => {
  let t: AppModulo;
  const vazio = vi.fn().mockResolvedValue([]);
  const repo = {
    empresas: vazio,
    filiais: vazio,
    veiculos: vazio,
    chamados: vazio,
    condutores: vazio,
    liberacoesAtivas: vazio,
    multasComPrazo: vazio,
    orcamento: vazio,
  };
  const abast = { listar: vazio, paraConsumo: vazio, regrasAtivas: vazio };

  beforeAll(async () => {
    t = await criarAppModulo(PainelModule, [
      [PainelRepositorio, repo],
      [AbastecimentosRepositorio, abast],
    ]);
  });
  afterAll(() => t.fechar());

  it('três visões em snake_case; visão inválida = 400', async () => {
    const op = await t.http().get('/painel').set('Authorization', TOKEN_SERVICO).expect(200);
    expect(op.body).toMatchObject({
      visao: 'operacional',
      total_veiculos: 0,
      checklists_atrasados: [],
    });
    const est = await t
      .http()
      .get('/painel?visao=estrategica&mes=2026-11')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(est.body).toMatchObject({ mes: 'novembro/2026', desvios: [] });
    const dir = await t
      .http()
      .get('/painel?visao=diretoria')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(dir.body.nota_frota).toMatchObject({ nota: null, faixa: 'sem_dados' });
    await t.http().get('/painel?visao=gerente').set('Authorization', TOKEN_SERVICO).expect(400);
  });

  it('GET /painel/nota-frota com pesos', async () => {
    const r = await t
      .http()
      .get('/painel/nota-frota?peso_checklists=50')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body.pesos).toEqual({
      checklists_em_dia: 50,
      chamados_no_prazo: 25,
      cadastros_completos: 25,
      tempo_resposta: 25,
    });
    await t
      .http()
      .get('/painel/nota-frota?peso_tempo=-1')
      .set('Authorization', TOKEN_SERVICO)
      .expect(400);
  });
});
