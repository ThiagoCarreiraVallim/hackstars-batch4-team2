import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FonteGastosFalsa } from '../__fixtures__/gastos-c3';
import { MetasRepositorioFalso } from '../__fixtures__/metas';
import { criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { AbastecimentosRepositorio } from '../abastecimentos/abastecimentos.repositorio';
import { FonteGastos } from './gastos.port';
import { MetasModule } from './metas.module';
import { MetasRepositorio } from './metas.repositorio';

const corpo = {
  filial_id: null,
  departamento_id: null,
  competencia_inicio: '2026-11',
  combustivel_litros_mes: 310,
  manutencao_reais_mes: 1500,
  custo_km_reais: 1.2,
  checklist_em_dia_pct: 90,
};

describe('MetasController (HTTP)', () => {
  let t: AppModulo;
  const vazio = vi.fn().mockResolvedValue([]);

  beforeAll(async () => {
    t = await criarAppModulo(MetasModule, [
      [MetasRepositorio, new MetasRepositorioFalso()],
      [FonteGastos, new FonteGastosFalsa()],
      [AbastecimentosRepositorio, { listar: vazio, paraConsumo: vazio, regrasAtivas: vazio }],
    ]);
  });
  afterAll(() => t.fechar());

  it('GET /metas em snake_case para quem tem painel:ler', async () => {
    const r = await t
      .http()
      .get('/metas')
      .set('Authorization', tokenPessoa('sub-gf', 'gestor_filial'))
      .expect(200);
    expect(r.body[0]).toMatchObject({ id: 'm-padrao', combustivel_litros_mes: 300, padrao: true });
    await t.http().get('/metas').set('Authorization', tokenPessoa('sub-c', 'condutor')).expect(403);
  });

  it('PUT /metas só com veiculos:editar; grava meta.definida', async () => {
    await t
      .http()
      .put('/metas')
      .set('Authorization', tokenPessoa('sub-gf', 'gestor_filial'))
      .send(corpo)
      .expect(403);
    const r = await t
      .http()
      .put('/metas')
      .set('Authorization', tokenPessoa('sub-frota', 'gestao_frota'))
      .send(corpo)
      .expect(200);
    expect(r.body).toMatchObject({ competencia_inicio: '2026-11-01', combustivel_litros_mes: 310 });
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'meta.definida', atorId: 'sub-frota' }),
    );
    const invalido = await t
      .http()
      .put('/metas')
      .set('Authorization', tokenPessoa('sub-frota', 'gestao_frota'))
      .send({ ...corpo, combustivel_litros_mes: 0 })
      .expect(400);
    expect(invalido.body.erros[0]).toEqual({
      campo: 'combustivel_litros_mes',
      mensagem: 'Informe um número maior que zero.',
    });
  });

  it('GET /metas/resultado valida o período', async () => {
    const r = await t
      .http()
      .get('/metas/resultado?de=2026-11&ate=2026-11')
      .set('Authorization', tokenPessoa('sub-frota', 'gestao_frota'))
      .expect(200);
    expect(r.body.linhas[0]).toHaveProperty('custo_km');
    expect(r.body.origem.combustivel).toBe('prime');
    await t
      .http()
      .get('/metas/resultado?de=2026-12&ate=2026-11')
      .set('Authorization', tokenPessoa('sub-frota', 'gestao_frota'))
      .expect(400);
  });
});
