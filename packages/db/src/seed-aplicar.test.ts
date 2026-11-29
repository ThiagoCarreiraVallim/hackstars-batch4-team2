import { getTableName } from 'drizzle-orm';
import type { Table } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import type { Db } from './client';
import { aplicarSeedSimulado } from './seed-aplicar';

/** Transação falsa: guarda a ordem das tabelas e como cada insert resolve conflito. */
function dbFalso() {
  const inserts: { tabela: string; linhas: number; conflito: string | null }[] = [];
  const tx = {
    insert(tabela: Table) {
      const registro = { tabela: getTableName(tabela), linhas: 0, conflito: null as string | null };
      inserts.push(registro);
      const etapa = {
        values(valores: unknown) {
          registro.linhas = Array.isArray(valores) ? valores.length : 1;
          return etapa;
        },
        onConflictDoNothing() {
          registro.conflito = 'nada';
          return Promise.resolve();
        },
        onConflictDoUpdate() {
          registro.conflito = 'update';
          return Promise.resolve();
        },
        then(resolve: (v: unknown) => void) {
          resolve(undefined);
        },
      };
      return etapa;
    },
    update() {
      return { set: () => ({ where: () => Promise.resolve() }) };
    },
    select() {
      return { from: () => ({ where: () => Promise.resolve([]) }) };
    },
    execute() {
      return Promise.resolve();
    },
  };
  const db = { transaction: (fn: (t: typeof tx) => Promise<void>) => fn(tx) };
  return { db: db as unknown as Db, inserts };
}

describe('aplicarSeedSimulado', () => {
  it('insere tudo numa transação, com ON CONFLICT, e registra no audit_log', async () => {
    const { db, inserts } = dbFalso();
    const resumo = await aplicarSeedSimulado(db);

    expect(resumo).toMatch(/^Seed simulado OK: 20 filiais/);
    expect(inserts[0]?.tabela).toBe('empresas');
    // pais antes dos filhos (FKs)
    const ordem = inserts.map((i) => i.tabela);
    expect(ordem.indexOf('filiais')).toBeLessThan(ordem.indexOf('veiculos'));
    expect(ordem.indexOf('veiculos')).toBeLessThan(ordem.indexOf('abastecimentos'));
    // idempotente: todo insert de dados resolve conflito; só o audit_log é append-only
    const auditoria = inserts.at(-1);
    expect(auditoria).toMatchObject({ tabela: 'audit_log', linhas: 1, conflito: null });
    expect(inserts.slice(0, -1).every((i) => i.conflito !== null && i.linhas > 0)).toBe(true);
  });
});
