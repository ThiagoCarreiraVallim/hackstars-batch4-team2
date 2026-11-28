// Gravação de km compartilhada (km informado, checklist, "peguei"/"devolvi"): todo km entra
// em registros_km e o km_atual do veículo só sobe (nunca volta).
import { registrosKm, veiculos, type Db } from '@frota/db';
import { eq, sql } from 'drizzle-orm';

/** `Db` ou a transação aberta (`db.transaction(async (tx) => ...)`). */
export type Executor = Pick<Db, 'insert' | 'update'>;

export type NovoRegistroKmDb = typeof registrosKm.$inferInsert;

export async function gravarKm(tx: Executor, registro: NovoRegistroKmDb, agora: Date) {
  const [novo] = await tx
    .insert(registrosKm)
    .values({ registradoEm: agora, criadoEm: agora, ...registro })
    .returning();
  await subirKmVeiculo(tx, registro.veiculoId, registro.km, agora);
  return novo!;
}

export async function subirKmVeiculo(tx: Executor, veiculoId: string, km: number, agora: Date) {
  await tx
    .update(veiculos)
    .set({ kmAtual: sql`greatest(${veiculos.kmAtual}, ${km})`, atualizadoEm: agora })
    .where(eq(veiculos.id, veiculoId));
}
