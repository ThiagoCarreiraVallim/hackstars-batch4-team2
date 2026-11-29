import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { RegrasAbastecimentoModule } from './regras-abastecimento.module';
import { RegrasAbastecimentoRepositorio } from './regras-abastecimento.repositorio';

const ID = '7b000000-0000-4000-8000-000000000001';
const VEICULO = 'c1000000-0000-4000-8000-000000000005';
const FILIAL = 'f1000000-0000-4000-8000-000000000001';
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
  atualizadoPor: 'sub-g',
  atualizadoPorNome: 'Gestora Teste',
};
const TANQUE_VEICULO = {
  veiculoId: VEICULO,
  placa: 'TST1A23',
  marca: 'Fiat',
  modelo: 'Strada',
  capacidadeVeiculoL: null,
  capacidadeModeloL: 58,
  capacidadeEfetivaL: 58,
};
const GESTAO = tokenPessoa('sub-g');
const GESTOR_FILIAL = tokenPessoa('sub-f', 'gestor_filial');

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
    tanquesVeiculos: vi.fn().mockResolvedValue({ itens: [TANQUE_VEICULO], total: 1 }),
    tanqueVeiculo: vi.fn(async (id: string) => (id === VEICULO ? TANQUE_VEICULO : null)),
    definirTanqueVeiculo: vi.fn(async (_id, cap: number | null) => ({
      ...TANQUE_VEICULO,
      capacidadeVeiculoL: cap,
      capacidadeEfetivaL: cap ?? 58,
    })),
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
      atualizado_por_nome: 'Gestora Teste',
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

  it('cria com corpo snake_case, edita e desativa com DELETE (gestão de frota)', async () => {
    await t
      .http()
      .post('/regras-abastecimento')
      .set('Authorization', GESTAO)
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
      .set('Authorization', GESTAO)
      .send({ escopo: 'filial' })
      .expect(400);
    const r = await t
      .http()
      .patch(`/regras-abastecimento/${ID}`)
      .set('Authorization', GESTAO)
      .send({ intervalo_minimo_min: 90 })
      .expect(200);
    expect(r.body.versao).toBe(2);
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'regra_abastecimento.atualizada',
        dados: {
          mudancas: expect.objectContaining({ intervaloMinimoMin: { antes: 120, depois: 90 } }),
        },
      }),
    );
    const d = await t
      .http()
      .delete(`/regras-abastecimento/${ID}`)
      .set('Authorization', GESTAO)
      .expect(200);
    expect(d.body.ativo).toBe(false);
  });

  it('escritas de regras e tanques: 403 para gestor de filial e token de serviço', async () => {
    const escritas = [
      () => t.http().post('/regras-abastecimento').send({}),
      () => t.http().patch(`/regras-abastecimento/${ID}`).send({ max_por_dia: 1 }),
      () => t.http().delete(`/regras-abastecimento/${ID}`),
      () => t.http().post('/tanques-modelo').send({ marca: 'Fiat', modelo: 'X', capacidade_l: 40 }),
      () => t.http().patch(`/tanques-modelo/${ID}`).send({ capacidade_l: 40 }),
      () => t.http().delete(`/tanques-modelo/${ID}`),
      () =>
        t
          .http()
          .put(`/regras-abastecimento/tanques-veiculos/${VEICULO}`)
          .send({ capacidade_tanque_l: 50 }),
    ];
    for (const escrita of escritas) {
      await escrita().set('Authorization', GESTOR_FILIAL).expect(403);
      await escrita().set('Authorization', TOKEN_SERVICO).expect(403);
    }
  });

  it('tanques-modelo: valida capacidade e 404', async () => {
    await t
      .http()
      .get('/tanques-modelo?busca=fiat')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    await t
      .http()
      .post('/tanques-modelo')
      .set('Authorization', GESTAO)
      .send({ marca: 'Fiat', modelo: 'Pulse', capacidade_l: 0 })
      .expect(400);
    await t
      .http()
      .post('/tanques-modelo')
      .set('Authorization', GESTAO)
      .send({ marca: 'Fiat', modelo: 'Pulse', capacidade_l: 47 })
      .expect(201);
    await t.http().get(`/tanques-modelo/${ID}`).set('Authorization', TOKEN_SERVICO).expect(404);
  });

  it('tanques por veículo: lista paginada com filtro e grava (null volta ao modelo)', async () => {
    const r = await t
      .http()
      .get(`/regras-abastecimento/tanques-veiculos?busca=tst&filial_id=${FILIAL}&pagina=2`)
      .set('Authorization', GESTAO)
      .expect(200);
    expect(r.body).toEqual({
      itens: [
        {
          veiculo_id: VEICULO,
          placa: 'TST1A23',
          marca: 'Fiat',
          modelo: 'Strada',
          capacidade_veiculo_l: null,
          capacidade_modelo_l: 58,
          capacidade_efetiva_l: 58,
        },
      ],
      total: 1,
    });
    expect(repo.tanquesVeiculos).toHaveBeenCalledWith(
      { busca: 'tst', filialId: FILIAL, pagina: 2, porPagina: 40 },
      expect.objectContaining({ filialIds: [FILIAL], vazio: false }),
    );
    // gestor de filial sem filial cadastrada: área vazia (C4), sem 403
    await t
      .http()
      .get('/regras-abastecimento/tanques-veiculos')
      .set('Authorization', GESTOR_FILIAL)
      .expect(200);
    expect(repo.tanquesVeiculos).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ vazio: true }),
    );
    await t
      .http()
      .get('/regras-abastecimento/tanques-veiculos?por_pagina=500')
      .set('Authorization', GESTAO)
      .expect(400);

    const s = await t
      .http()
      .put(`/regras-abastecimento/tanques-veiculos/${VEICULO}`)
      .set('Authorization', GESTAO)
      .send({ capacidade_tanque_l: 62 })
      .expect(200);
    expect(s.body).toMatchObject({ capacidade_veiculo_l: 62, capacidade_efetiva_l: 62 });
    const v = await t
      .http()
      .put(`/regras-abastecimento/tanques-veiculos/${VEICULO}`)
      .set('Authorization', GESTAO)
      .send({ capacidade_tanque_l: null })
      .expect(200);
    expect(v.body).toMatchObject({ capacidade_veiculo_l: null, capacidade_efetiva_l: 58 });
    expect(t.auditoria.registrar).toHaveBeenLastCalledWith(
      expect.objectContaining({
        acao: 'veiculo.tanque_alterado',
        entidadeId: VEICULO,
        dados: expect.objectContaining({ depois: { capacidadeTanqueL: null } }),
      }),
    );
    for (const capacidade of [10, 501, 'x']) {
      await t
        .http()
        .put(`/regras-abastecimento/tanques-veiculos/${VEICULO}`)
        .set('Authorization', GESTAO)
        .send({ capacidade_tanque_l: capacidade })
        .expect(400);
    }
    await t
      .http()
      .put('/regras-abastecimento/tanques-veiculos/00000000-0000-4000-8000-000000000000')
      .set('Authorization', GESTAO)
      .send({ capacidade_tanque_l: 50 })
      .expect(404);
  });
});
