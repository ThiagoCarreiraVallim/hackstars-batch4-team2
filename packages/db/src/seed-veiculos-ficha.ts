// F01 (ficha do veículo): vínculos de condutores e um CRLV SIMULADOS para a demo. Todo veículo
// simulado com condutor fixo ganha o vínculo principal; dois veículos do cenário ganham um
// segundo condutor. O CRLV do cenário tem validade, mas o arquivo fica para a demo enviar.
// Idempotente: ON CONFLICT DO NOTHING e ids fixos.
import { sql } from 'drizzle-orm';
import type { Db } from './client';
import { documentos, veiculoCondutores, veiculos } from './schema';
import { CENARIO_IDS } from './seed-cenario';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const P = CENARIO_IDS.pessoas;
const V = CENARIO_IDS.veiculos;

/** Segundo condutor (não principal) de veículos do cenário. */
export const VINCULOS_EXTRAS_SEED = [
  { veiculoId: V.hilux, condutorId: P.carlos },
  { veiculoId: V.polo, condutorId: P.lucas },
] as const;

/** CRLV simulado do Hilux: validade no ano que vem, ainda sem arquivo e sem liberação. */
export const CRLV_SEED = {
  id: 'd0c00000-0000-4000-8000-000000000001',
  veiculoId: V.hilux,
  tipo: 'crlv' as const,
  descricao: '2026',
  vencimento: new Date('2027-10-31T00:00:00Z'),
  simulado: true,
};

export async function aplicarSeedVeiculosFicha(tx: Tx | Db): Promise<void> {
  await tx.execute(sql`
    INSERT INTO ${veiculoCondutores} (veiculo_id, condutor_id, principal, vinculado_por, simulado)
    SELECT ${veiculos.id}, ${veiculos.condutorId}, true, 'seed', true
    FROM ${veiculos}
    WHERE ${veiculos.simulado} AND ${veiculos.condutorId} IS NOT NULL
    ON CONFLICT DO NOTHING`);
  await tx
    .insert(veiculoCondutores)
    .values(
      VINCULOS_EXTRAS_SEED.map((v) => ({
        ...v,
        principal: false,
        vinculadoPor: 'seed',
        simulado: true,
      })),
    )
    .onConflictDoNothing();
  await tx.insert(documentos).values(CRLV_SEED).onConflictDoNothing();
}
