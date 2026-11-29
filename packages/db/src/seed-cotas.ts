// Cota pessoal de combustível (litros/mês) de algumas pessoas SIMULADAS do cenário da demo.
// As demais ficam sem cota (null). Idempotente: rodar de novo regrava os mesmos valores.
import { inArray, sql } from 'drizzle-orm';
import type { Db } from './client';
import { condutores } from './schema';
import { CENARIO_IDS } from './seed-cenario';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Pessoa → litros por mês. Quem não está aqui fica sem cota pessoal. */
export const COTAS_SEED: Readonly<Record<string, number>> = {
  [CENARIO_IDS.pessoas.joao]: 120,
  [CENARIO_IDS.pessoas.carlos]: 80,
  [CENARIO_IDS.pessoas.thiago]: 200,
};

export async function aplicarSeedCotas(tx: Tx | Db): Promise<void> {
  const ids = Object.keys(COTAS_SEED);
  const casos = sql.join(
    ids.map((id) => sql`WHEN ${condutores.id} = ${id} THEN ${COTAS_SEED[id]}::numeric`),
    sql` `,
  );
  await tx
    .update(condutores)
    .set({ cotaLitrosMes: sql`CASE ${casos} END` })
    .where(inArray(condutores.id, ids));
}
