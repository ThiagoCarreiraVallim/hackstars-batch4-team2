// Testes com Postgres real: só rodam com DATABASE_URL_TESTE (banco já migrado), ex.:
//   DATABASE_URL_TESTE=postgres://frota:frota@localhost:5432/frota_teste pnpm --filter @frota/api test
// Sem a variável, esses describe ficam como "skipped" e os testes usam repositórios falsos.
import { fileURLToPath } from 'node:url';
import { createDb } from '@frota/db';
import { describe } from 'vitest';

export const URL_TESTE = process.env.DATABASE_URL_TESTE;
export const describeComBanco = describe.skipIf(!URL_TESTE);
export const conectarTeste = () => createDb(URL_TESTE!, { max: 2 });

/** Sufixo aleatório para não colidir com dados de outra execução. */
export const sufixo = () => Math.random().toString(36).slice(2, 8);

/**
 * Banco descartável no mesmo servidor de DATABASE_URL_TESTE, migrado e com o seed simulado:
 * para testes que leem a fila inteira (ex.: worker da validação das fotos) sem esbarrar nas
 * linhas dos outros testes. Apague com `descartar()` no afterAll.
 */
export async function criarBancoDescartavel(prefixo: string) {
  const { default: postgres } = await import('postgres');
  const { migrarBanco } = await import('@frota/db/migrar');
  const nome = `${prefixo}_${process.pid}_${Date.now().toString(36)}`;
  const admin = postgres(URL_TESTE!, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database "${nome}"`);
  const url = new URL(URL_TESTE!);
  url.pathname = `/${nome}`;
  const pastaMigracoes = fileURLToPath(new URL('../../../../packages/db/drizzle', import.meta.url));
  await migrarBanco({ url: url.toString(), pastaMigracoes, seed: true, log: () => {} });
  return {
    url: url.toString(),
    conectar: (max = 2) => createDb(url.toString(), { max }),
    async descartar() {
      await admin.unsafe(`drop database if exists "${nome}" with (force)`);
      await admin.end();
    },
  };
}
