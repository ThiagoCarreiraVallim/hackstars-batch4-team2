// Metas SIMULADAS da demo (F13): o padrão do grupo (todas as filiais, qualquer departamento) e
// metas próprias de três departamentos. Idempotente: ids fixos + ON CONFLICT DO NOTHING.
import { inArray } from 'drizzle-orm';
import type { Db } from './client';
import { departamentos, metas } from './schema';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Vale desde janeiro de 2026 (antes de todo dado do seed). */
export const COMPETENCIA_METAS_SEED = new Date('2026-01-01T00:00:00Z');

export interface MetaSeed {
  id: string;
  /** null = padrão do grupo. */
  departamento: string | null;
  combustivelLitrosMes: number;
  manutencaoReaisMes: number;
  custoKmReais: number;
  checklistEmDiaPct: number;
}

export const METAS_SEED: readonly MetaSeed[] = [
  {
    id: 'e7a00000-0000-4000-8000-000000000001',
    departamento: null,
    combustivelLitrosMes: 300,
    manutencaoReaisMes: 1500,
    custoKmReais: 1.2,
    checklistEmDiaPct: 90,
  },
  {
    id: 'e7a00000-0000-4000-8000-000000000002',
    departamento: 'servicos',
    combustivelLitrosMes: 900,
    manutencaoReaisMes: 4000,
    custoKmReais: 1.1,
    checklistEmDiaPct: 90,
  },
  {
    id: 'e7a00000-0000-4000-8000-000000000003',
    departamento: 'comercial',
    combustivelLitrosMes: 400,
    manutencaoReaisMes: 1200,
    custoKmReais: 0.9,
    checklistEmDiaPct: 90,
  },
  {
    id: 'e7a00000-0000-4000-8000-000000000004',
    departamento: 'pecas',
    combustivelLitrosMes: 350,
    manutencaoReaisMes: 1500,
    custoKmReais: 1.3,
    checklistEmDiaPct: 85,
  },
];

export async function aplicarSeedMetas(tx: Tx | Db): Promise<void> {
  const codigos = METAS_SEED.flatMap((m) => (m.departamento ? [m.departamento] : []));
  const deps = await tx
    .select({ id: departamentos.id, codigo: departamentos.codigo })
    .from(departamentos)
    .where(inArray(departamentos.codigo, codigos as (typeof departamentos.$inferSelect.codigo)[]));
  const idDe = new Map(deps.map((d) => [d.codigo as string, d.id]));
  const linhas = METAS_SEED.filter((m) => !m.departamento || idDe.has(m.departamento)).map((m) => ({
    id: m.id,
    filialId: null,
    departamentoId: m.departamento ? idDe.get(m.departamento)! : null,
    competenciaInicio: COMPETENCIA_METAS_SEED,
    combustivelLitrosMes: m.combustivelLitrosMes,
    manutencaoReaisMes: m.manutencaoReaisMes,
    custoKmReais: m.custoKmReais,
    checklistEmDiaPct: m.checklistEmDiaPct,
    atualizadoPor: 'seed',
    simulado: true,
  }));
  if (!linhas.length) return;
  // não sobrescreve meta que uma pessoa já editou na tela
  await tx.insert(metas).values(linhas).onConflictDoNothing();
}
