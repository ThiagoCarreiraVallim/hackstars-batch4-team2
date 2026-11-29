import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FonteGastosFalsa } from '../__fixtures__/gastos-c3';
import { MetasRepositorioFalso, NotaFrotaRepositorioFalso } from '../__fixtures__/metas';
import { criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { AbastecimentosRepositorio } from '../abastecimentos/abastecimentos.repositorio';
import { FonteGastos } from '../metas/gastos.port';
import { MetasRepositorio } from '../metas/metas.repositorio';
import { NotaFrotaRepositorio } from '../nota-frota/nota-frota.repositorio';
import { DiretoriaModule } from './diretoria.module';

describe('DiretoriaController (HTTP)', () => {
  let t: AppModulo;
  const vazio = vi.fn().mockResolvedValue([]);

  beforeAll(async () => {
    t = await criarAppModulo(DiretoriaModule, [
      [NotaFrotaRepositorio, new NotaFrotaRepositorioFalso()],
      [MetasRepositorio, new MetasRepositorioFalso()],
      [FonteGastos, new FonteGastosFalsa()],
      [AbastecimentosRepositorio, { listar: vazio, paraConsumo: vazio, regrasAtivas: vazio }],
    ]);
  });
  afterAll(() => t.fechar());

  it('resumo e ranking em snake_case para a diretoria', async () => {
    const auth = tokenPessoa('sub-dir', 'diretoria');
    const r = await t
      .http()
      .get('/diretoria/resumo?de=2026-11&ate=2026-11')
      .set('Authorization', auth)
      .expect(200);
    expect(r.body).toHaveProperty('gasto_total');
    expect(r.body).toHaveProperty('onde_economizar');
    const k = await t.http().get('/diretoria/ranking').set('Authorization', auth).expect(200);
    expect(k.body).toHaveProperty('diferenca_melhor_pior');
  });

  it('gestor de filial recebe 403 com a mensagem; filtro inválido = 400', async () => {
    const r = await t
      .http()
      .get('/diretoria/resumo')
      .set('Authorization', tokenPessoa('sub-gf', 'gestor_filial'))
      .expect(403);
    expect(r.body.message).toBe('Seu perfil não vê a visão da diretoria.');
    await t
      .http()
      .get('/diretoria/ranking?filial_id=x')
      .set('Authorization', tokenPessoa('sub-dir', 'diretoria'))
      .expect(400);
  });
});
