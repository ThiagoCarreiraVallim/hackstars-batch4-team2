// C4: setor das pessoas SIMULADAS. Mesma regra do backfill da migração: a pessoa recebe o
// departamento do veículo fixo dela (`veiculos.condutor_id`) quando ele é único. Quem já tem
// setor não muda. Idempotente. Os setores dos gestores (`usuario_departamentos`) não entram
// aqui: os usuários nascem no primeiro login (JIT).
import { sql } from 'drizzle-orm';
import type { Db } from './client';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** UPDATE do setor das pessoas do seed a partir do veículo fixo (departamento único). */
export const SQL_SETOR_PESSOAS_SEED = sql`
  UPDATE condutores c
     SET departamento_id = v.departamento_id
    FROM (
      SELECT condutor_id, min(departamento_id::text)::uuid AS departamento_id
        FROM veiculos
       WHERE condutor_id IS NOT NULL AND departamento_id IS NOT NULL
       GROUP BY condutor_id
      HAVING count(DISTINCT departamento_id) = 1
    ) v
   WHERE c.id = v.condutor_id
     AND c.departamento_id IS NULL
     AND c.simulado`;

export async function aplicarSeedEscopo(tx: Tx | Db): Promise<void> {
  await tx.execute(SQL_SETOR_PESSOAS_SEED);
}
