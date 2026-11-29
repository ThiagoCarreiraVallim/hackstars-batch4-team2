// Postgres real (DATABASE_URL_TESTE, banco migrado e com o seed simulado). Sem ela: skipped.
import { checklistFotos, checklistFotosExigidas, checklists } from '@frota/db';
import { desc, eq } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../../__fixtures__/banco';
import { NAO_EXISTE, VEICULOS } from '../../__fixtures__/cenario';
import { PreValidacaoRepositorioDrizzle } from './pre-validacao.repositorio';

describeComBanco('PreValidacaoRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new PreValidacaoRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('posição da foto exigida; id desconhecido = null', async () => {
    const [f] = await conexao.db.select().from(checklistFotosExigidas).limit(1);
    expect(await repo.posicaoDaFotoExigida(f!.id)).toBe(f!.posicao);
    expect(await repo.posicaoDaFotoExigida(NAO_EXISTE)).toBeNull();
  });

  it('placa, km do último checklist e foto repetida do veículo', async () => {
    const [ultimo] = await conexao.db
      .select({ id: checklists.id, km: checklists.km })
      .from(checklists)
      .where(eq(checklists.veiculoId, VEICULOS.polo))
      .orderBy(desc(checklists.realizadoEm))
      .limit(1);
    const [foto] = ultimo
      ? await conexao.db
          .select({ sha256: checklistFotos.sha256 })
          .from(checklistFotos)
          .where(eq(checklistFotos.checklistId, ultimo.id))
          .limit(1)
      : [];
    const ctx = await repo.contextoVeiculo(VEICULOS.polo, foto?.sha256 ?? 'f'.repeat(64));
    expect(ctx).toMatchObject({ placa: expect.any(String), kmAnterior: ultimo?.km ?? null });
    expect(ctx!.repetida).toBe(Boolean(foto));
    expect((await repo.contextoVeiculo(VEICULOS.polo, '0'.repeat(64)))!.repetida).toBe(false);
    expect(await repo.contextoVeiculo(NAO_EXISTE, '0'.repeat(64))).toBeNull();
  });
});
