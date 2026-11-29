// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { resolverRecorte } from '../metas/recorte';
import { NotaFrotaRepositorioDrizzle } from './nota-frota.repositorio';

describeComBanco('NotaFrotaRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new NotaFrotaRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('lê chamados do período e pessoas ativas com o nº de telefones', async () => {
    const recorte = resolverRecorte(
      { de: new Date('2026-01-01T00:00:00Z'), ate: new Date('2026-11-01T00:00:00Z') },
      {},
      new Date('2026-11-28T12:00:00Z'),
    );
    const chamados = await repo.chamados(recorte);
    expect(chamados.every((c) => c.status !== 'cancelado')).toBe(true);
    const pessoas = await repo.pessoas(recorte);
    expect(pessoas.length).toBeGreaterThan(0);
    expect(typeof pessoas[0]!.telefones).toBe('number');
  });
});
