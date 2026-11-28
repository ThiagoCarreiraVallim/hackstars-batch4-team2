// pnpm db:seed — insere os dados simulados (idempotente: IDs determinísticos + ON CONFLICT DO NOTHING).
import { createDb } from './client';
import { auditLog, condutores, contratos, departamentos, filiais, veiculos } from './schema';
import { SEMENTE_PADRAO, gerarSeed } from './seed';

// mesmo padrão do drizzle.config.ts: o Postgres do docker-compose local
const url = process.env.DATABASE_URL ?? 'postgres://frota:frota@localhost:5432/frota';

const { db, sql } = createDb(url, { max: 1 });
const dados = gerarSeed();

try {
  await db.transaction(async (tx) => {
    await tx.insert(filiais).values(dados.filiais).onConflictDoNothing();
    await tx.insert(departamentos).values(dados.departamentos).onConflictDoNothing();
    await tx.insert(condutores).values(dados.condutores).onConflictDoNothing();
    await tx.insert(veiculos).values(dados.veiculos).onConflictDoNothing();
    await tx.insert(contratos).values(dados.contratos).onConflictDoNothing();
    await tx.insert(auditLog).values({
      atorId: 'seed',
      acao: 'seed.executado',
      entidade: 'sistema',
      origem: 'seed',
      dados: {
        simulado: true,
        semente: SEMENTE_PADRAO,
        filiais: dados.filiais.length,
        veiculos: dados.veiculos.length,
        condutores: dados.condutores.length,
      },
    });
  });
  console.info(
    `Seed simulado OK: ${dados.filiais.length} filiais, ${dados.veiculos.length} veículos, ` +
      `${dados.condutores.length} condutores, ${dados.contratos.length} contratos.`,
  );
} finally {
  await sql.end();
}
