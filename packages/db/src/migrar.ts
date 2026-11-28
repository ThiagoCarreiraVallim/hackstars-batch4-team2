// Migração do banco fora do drizzle-kit: roda as migrações SQL de packages/db/drizzle com o
// migrator do drizzle-orm (mesma tabela drizzle.__drizzle_migrations do `pnpm db:migrate`)
// e, se pedido, grava o seed simulado. Usado pelo serviço one-shot `migrate` do deploy
// (apps/api/src/migrar.cli.ts, infra/deploy/docker-compose.prod.yml).
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { createDb } from './client';
import { aplicarSeedSimulado } from './seed-aplicar';

export interface OpcoesMigracao {
  url: string;
  /** Pasta com `meta/_journal.json` e os `.sql` (packages/db/drizzle). */
  pastaMigracoes: string;
  /** Grava o seed simulado depois das migrações (idempotente). */
  seed?: boolean;
  log?: (mensagem: string) => void;
}

/** `1`, `true` ou `sim` ligam (SEED_SIMULADO no deploy). */
export function flagLigada(valor: string | undefined): boolean {
  return ['1', 'true', 'sim'].includes((valor ?? '').trim().toLowerCase());
}

export async function migrarBanco({
  url,
  pastaMigracoes,
  seed = false,
  log = console.info,
}: OpcoesMigracao): Promise<void> {
  const { db, sql } = createDb(url, { max: 1 });
  try {
    log(`migrar: aplicando migrações de ${pastaMigracoes}`);
    await migrate(db, { migrationsFolder: pastaMigracoes });
    log('migrar: banco em dia');
    if (seed) log(`migrar: ${await aplicarSeedSimulado(db)}`);
  } finally {
    await sql.end();
  }
}
