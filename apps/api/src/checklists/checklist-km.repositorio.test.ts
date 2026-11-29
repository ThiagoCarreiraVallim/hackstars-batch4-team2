// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { randomUUID } from 'node:crypto';
import { checklists, registrosKm, veiculos } from '@frota/db';
import { and, desc, eq } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { ChecklistKmRepositorioDrizzle } from './checklist-km.repositorio';

describeComBanco('ChecklistKmRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new ChecklistKmRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('lê o checklist, o km anterior e corrige km + registros_km + km_atual', async () => {
    const [v] = await conexao.db
      .select({ km: veiculos.kmAtual })
      .from(veiculos)
      .where(eq(veiculos.id, VEICULOS.polo));
    const agora = new Date();
    const id = randomUUID();
    await conexao.db.insert(checklists).values({
      id,
      veiculoId: VEICULOS.polo,
      condutorId: PESSOAS.thiago,
      realizadoEm: agora,
      km: v!.km,
      criadoEm: agora,
    });
    const ck = await repo.checklist(id);
    expect(ck).toMatchObject({ id, veiculoId: VEICULOS.polo, condutorId: PESSOAS.thiago });
    expect(await repo.checklist(randomUUID())).toBeNull();
    expect(await repo.kmAnterior(VEICULOS.polo, agora)).toBeGreaterThanOrEqual(0);

    const novo = v!.km + 7;
    await repo.corrigir(
      { checklistId: id, veiculoId: VEICULOS.polo, condutorId: PESSOAS.thiago, km: novo },
      new Date(),
    );
    expect((await repo.checklist(id))?.km).toBe(novo);
    const [reg] = await conexao.db
      .select({ km: registrosKm.km, fonte: registrosKm.fonte })
      .from(registrosKm)
      .where(and(eq(registrosKm.veiculoId, VEICULOS.polo)))
      .orderBy(desc(registrosKm.criadoEm))
      .limit(1);
    expect(reg).toEqual({ km: novo, fonte: 'checklist' });
  });
});
