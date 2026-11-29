// Banco descartável para os testes da carga do Prime: cria um database novo no MESMO servidor
// de DATABASE_URL_TESTE (local do docker-compose ou o serviço Postgres da CI), aplica as
// migrações (e, se pedido, o seed simulado) e apaga tudo no fim. Assim os testes não mexem no
// banco que os testes da API usam. Nunca aponte DATABASE_URL_TESTE para um banco com dado real.
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { createDb } from '../client';
import { migrarBanco } from '../migrar';

export const PASTA_MIGRACOES = fileURLToPath(new URL('../../drizzle', import.meta.url));

export async function criarBancoTemporario(urlBase: string, o: { seed?: boolean } = {}) {
  const nome = `frota_teste_prime_${process.pid}_${Date.now().toString(36)}`;
  const admin = postgres(urlBase, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database "${nome}"`);
  const url = new URL(urlBase);
  url.pathname = `/${nome}`;
  await migrarBanco({
    url: url.toString(),
    pastaMigracoes: PASTA_MIGRACOES,
    seed: o.seed ?? false,
    log: () => {},
  });
  const { db, sql } = createDb(url.toString(), { max: 1 });
  return {
    db,
    sql,
    url: url.toString(),
    async descartar() {
      await sql.end();
      await admin.unsafe(`drop database if exists "${nome}" with (force)`);
      await admin.end();
    },
  };
}
