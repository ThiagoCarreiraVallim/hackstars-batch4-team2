import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { RegrasAbastecimentoModule } from './regras-abastecimento.module';
import { RegrasAbastecimentoRepositorio } from './regras-abastecimento.repositorio';

const ID = '7b000000-0000-4000-8000-000000000001';
const VEICULO = 'c1000000-0000-4000-8000-000000000005';
const REGRA = {
  id: ID,
  escopo: 'geral',
  filialId: null,
  veiculoId: null,
  horaInicio: '05:00',
  horaFim: '21:00',
  intervaloMinimoMin: 120,
  maxPorDia: 3,
  faixasKmL: { diesel: { min: 5, max: 13 } },
  ativo: true,
  versao: 1,
};

describe('RegrasAbastecimentoController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    listar: vi.fn().mockResolvedValue([REGRA]),
    porId: vi.fn(async (id: string) => (id === ID ? REGRA : null)),
    criar: vi.fn(async (d) => ({ ...REGRA, ...d })),
    atualizar: vi.fn(async (_id, d) => ({ ...REGRA, ...d, versao: 2 })),
    veiculo: vi.fn(async (id: string) => (id === VEICULO ? { id, filialId: 'f1' } : null)),
    tanques: vi.fn().mockResolvedValue([]),
    tanquePorId: vi.fn().mockResolvedValue(null),
    criarTanque: vi.fn(async (d) => ({ id: 't1', ...d })),
    atualizarTanque: vi.fn(),
    removerTanque: vi.fn(),
  };

  beforeAll(async () => {
    t = await criarAppModulo(RegrasAbastecimentoModule, [[RegrasAbastecimentoRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('lista, vigente e detalhe em snake_case', async () => {
    const r = await t
      .http()
      .get('/regras-abastecimento?ativo=true')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body[0]).toMatchObject({
      max_por_dia: 3,
      faixas_km_l: { diesel: { min: 5, max: 13 } },
    });
    await t
      .http()
      .get(`/regras-abastecimento/vigente?veiculo_id=${VEICULO}`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    await t
      .http()
      .get('/regras-abastecimento/vigente')
      .set('Authorization', TOKEN_SERVICO)
      .expect(400);
    await t
      .http()
      .get(`/regras-abastecimento/${ID}`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
  });

  it('cria com corpo snake_case, edita e desativa com DELETE', async () => {
    await t
      .http()
      .post('/regras-abastecimento')
      .set('Authorization', tokenPessoa('sub-g'))
      .send({ escopo: 'veiculo', veiculo_id: VEICULO, max_por_dia: 2, hora_inicio: '06:00' })
      .expect(201);
    expect(repo.criar).toHaveBeenCalledWith(
      expect.objectContaining({
        escopo: 'veiculo',
        veiculoId: VEICULO,
        maxPorDia: 2,
        horaInicio: '06:00',
      }),
      'sub-g',
      expect.any(Date),
    );
    await t
      .http()
      .post('/regras-abastecimento')
      .set('Authorization', tokenPessoa('sub-g'))
      .send({ escopo: 'filial' })
      .expect(400);
    await t
      .http()
      .patch(`/regras-abastecimento/${ID}`)
      .set('Authorization', TOKEN_SERVICO)
      .send({ intervalo_minimo_min: 90 })
      .expect(403);
    await t
      .http()
      .patch(`/regras-abastecimento/${ID}`)
      .set('Authorization', tokenPessoa('sub-c', 'gestor_filial'))
      .send({ intervalo_minimo_min: 90 })
      .expect(403);
    const r = await t
      .http()
      .patch(`/regras-abastecimento/${ID}`)
      .set('Authorization', tokenPessoa('sub-g'))
      .send({ intervalo_minimo_min: 90 })
      .expect(200);
    expect(r.body.versao).toBe(2);
    const d = await t
      .http()
      .delete(`/regras-abastecimento/${ID}`)
      .set('Authorization', tokenPessoa('sub-g'))
      .expect(200);
    expect(d.body.ativo).toBe(false);
  });

  it('tanques-modelo: valida capacidade, 404 e escrita só com veiculos:editar', async () => {
    await t
      .http()
      .get('/tanques-modelo?busca=fiat')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    await t
      .http()
      .post('/tanques-modelo')
      .set('Authorization', TOKEN_SERVICO)
      .send({ marca: 'Fiat', modelo: 'Pulse', capacidade_l: 47 })
      .expect(403);
    await t
      .http()
      .post('/tanques-modelo')
      .set('Authorization', tokenPessoa('sub-g'))
      .send({ marca: 'Fiat', modelo: 'Pulse', capacidade_l: 0 })
      .expect(400);
    await t
      .http()
      .post('/tanques-modelo')
      .set('Authorization', tokenPessoa('sub-g'))
      .send({ marca: 'Fiat', modelo: 'Pulse', capacidade_l: 47 })
      .expect(201);
    await t.http().get(`/tanques-modelo/${ID}`).set('Authorization', TOKEN_SERVICO).expect(404);
  });
});
