import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FonteGastosFalsa } from '../__fixtures__/gastos-c3';
import { MetasRepositorioFalso, NotaFrotaRepositorioFalso } from '../__fixtures__/metas';
import { criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { AbastecimentosRepositorio } from '../abastecimentos/abastecimentos.repositorio';
import { FonteGastos } from '../metas/gastos.port';
import { MetasRepositorio } from '../metas/metas.repositorio';
import { NotaFrotaModule } from './nota-frota.module';
import { NotaFrotaRepositorio } from './nota-frota.repositorio';

describe('NotaFrotaController (HTTP)', () => {
  let t: AppModulo;
  const vazio = vi.fn().mockResolvedValue([]);

  beforeAll(async () => {
    t = await criarAppModulo(NotaFrotaModule, [
      [NotaFrotaRepositorio, new NotaFrotaRepositorioFalso()],
      [MetasRepositorio, new MetasRepositorioFalso()],
      [FonteGastos, new FonteGastosFalsa()],
      [AbastecimentosRepositorio, { listar: vazio, paraConsumo: vazio, regrasAtivas: vazio }],
    ]);
  });
  afterAll(() => t.fechar());

  it('GET /painel/nota-frota em snake_case, agrupado por filial', async () => {
    const r = await t
      .http()
      .get('/painel/nota-frota?de=2026-11&ate=2026-11')
      .set('Authorization', tokenPessoa('sub-frota', 'gestao_frota'))
      .expect(200);
    expect(r.body.pesos).toEqual({
      checklists_em_dia: 30,
      chamados_no_prazo: 30,
      cadastros_completos: 20,
      chamados_com_responsavel: 20,
    });
    expect(r.body.itens[0]).toHaveProperty('componentes');
    expect(r.body.geral).toHaveProperty('motivo');
  });

  it('gestor de filial sem filial na sessão (C4): nenhuma filial', async () => {
    const r = await t
      .http()
      .get('/painel/nota-frota?de=2026-11&ate=2026-11')
      .set('Authorization', tokenPessoa('sub-gf', 'gestor_filial'))
      .expect(200);
    expect(r.body.itens).toEqual([]);
  });

  it('agrupar inválido = 400; sem painel:ler = 403', async () => {
    await t
      .http()
      .get('/painel/nota-frota?agrupar=dia')
      .set('Authorization', tokenPessoa('sub-gf', 'gestor_filial'))
      .expect(400);
    await t
      .http()
      .get('/painel/nota-frota')
      .set('Authorization', tokenPessoa('sub-c', 'condutor'))
      .expect(403);
  });
});
