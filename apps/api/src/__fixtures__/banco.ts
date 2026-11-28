// Testes com Postgres real: só rodam com DATABASE_URL_TESTE (banco já migrado), ex.:
//   DATABASE_URL_TESTE=postgres://frota:frota@localhost:5432/frota_teste pnpm --filter @frota/api test
// Sem a variável, esses describe ficam como "skipped" e os testes usam repositórios falsos.
import { createDb } from '@frota/db';
import { describe } from 'vitest';

export const URL_TESTE = process.env.DATABASE_URL_TESTE;
export const describeComBanco = describe.skipIf(!URL_TESTE);
export const conectarTeste = () => createDb(URL_TESTE!, { max: 2 });

/** Sufixo aleatório para não colidir com dados de outra execução. */
export const sufixo = () => Math.random().toString(36).slice(2, 8);
