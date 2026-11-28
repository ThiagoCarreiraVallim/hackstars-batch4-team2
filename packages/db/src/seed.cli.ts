// pnpm db:seed - insere os dados simulados (idempotente: IDs determinísticos + ON CONFLICT).
import { createDb } from './client';
import { aplicarSeedSimulado } from './seed-aplicar';

// mesmo padrão do drizzle.config.ts: o Postgres do docker-compose local
const url = process.env.DATABASE_URL ?? 'postgres://frota:frota@localhost:5432/frota';

const { db, sql } = createDb(url, { max: 1 });

try {
  console.info(await aplicarSeedSimulado(db));
} finally {
  await sql.end();
}
