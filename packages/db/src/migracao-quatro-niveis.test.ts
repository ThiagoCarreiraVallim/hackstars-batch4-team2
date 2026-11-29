// Migração 0027 (#127) num Postgres descartável: quem tinha admin_ti, financeiro ou prestador vai
// para o nível novo, com audit_log, e rodar de novo não muda nada. Só com DATABASE_URL_TESTE
// (servidor local do docker-compose ou o serviço da CI); sem ela, skipped.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES, criarBancoTemporario } from './__fixtures__/banco-temporario';

const URL_BASE = process.env.DATABASE_URL_TESTE;
const SQL_0027 = readFileSync(join(PASTA_MIGRACOES, '0027_quatro_niveis.sql'), 'utf8');

describe.skipIf(!URL_BASE)('migração 0027: quatro níveis (Postgres)', () => {
  let banco: Awaited<ReturnType<typeof criarBancoTemporario>>;
  const rodar0027 = async () => {
    for (const parte of SQL_0027.split('--> statement-breakpoint')) await banco.sql.unsafe(parte);
  };

  beforeAll(async () => {
    banco = await criarBancoTemporario(URL_BASE!, { seed: true });
    await banco.sql.unsafe(`
      INSERT INTO usuarios (logto_id, papel, papeis_logto) VALUES
        ('sub-ti', 'admin_ti', '["admin_ti"]'),
        ('sub-fin', 'financeiro', '["financeiro", "diretoria"]'),
        ('sub-pre', 'prestador', '["prestador"]'),
        ('sub-misto', 'gestao_frota', '["admin_ti", "gestao_frota", "financeiro"]'),
        ('sub-pre-cond', 'prestador', '["prestador", "condutor"]'),
        ('sub-ok', 'diretoria', '["diretoria"]');
      UPDATE condutores SET papel = 'admin_ti'
        WHERE id = (SELECT id FROM condutores ORDER BY id LIMIT 1);
      UPDATE condutores SET papel = 'prestador'
        WHERE id = (SELECT id FROM condutores ORDER BY id OFFSET 1 LIMIT 1);
    `);
    await rodar0027();
  }, 120_000);
  afterAll(() => banco?.descartar());

  it('usuarios: papel e papeis_logto no mapeamento; prestador sozinho fica sem acesso', async () => {
    const linhas = await banco.sql<{ logto_id: string; papel: string | null; papeis: string[] }[]>`
      SELECT logto_id, papel, papeis_logto AS papeis FROM usuarios
      WHERE logto_id LIKE 'sub-%' ORDER BY logto_id`;
    expect(Object.fromEntries(linhas.map((l) => [l.logto_id, [l.papel, l.papeis]]))).toEqual({
      'sub-fin': ['diretoria', ['diretoria']],
      'sub-misto': ['gestao_frota', ['gestao_frota', 'diretoria']],
      'sub-ok': ['diretoria', ['diretoria']],
      'sub-pre': [null, []],
      'sub-pre-cond': ['condutor', ['condutor']],
      'sub-ti': ['gestao_frota', ['gestao_frota']],
    });
  });

  it('condutores: nenhum papel legado sobra', async () => {
    const [{ n }] = await banco.sql<{ n: number }[]>`
      SELECT count(*)::int AS n FROM condutores
      WHERE papel IN ('admin_ti', 'financeiro', 'prestador')`;
    expect(n).toBe(0);
  });

  it('cada linha alterada vira um evento no audit_log; quem ficou sem acesso vem marcado', async () => {
    const eventos = await banco.sql<{ acao: string; dados: Record<string, unknown> }[]>`
      SELECT acao, dados FROM audit_log WHERE acao LIKE '%.papel_migrado' ORDER BY id`;
    expect(eventos.filter((e) => e.acao === 'usuario.papel_migrado')).toHaveLength(5);
    expect(eventos.filter((e) => e.acao === 'condutor.papel_migrado')).toHaveLength(2);
    expect(eventos.find((e) => e.dados.logtoId === 'sub-pre')?.dados).toMatchObject({
      papelAntes: 'prestador',
      papelDepois: null,
      semAcesso: true,
    });
    expect(
      eventos.find((e) => e.dados.papelAntes === 'admin_ti' && !e.dados.logtoId)?.dados,
    ).toMatchObject({ papelDepois: 'gestao_frota' });
  });

  it('idempotente: rodar de novo não muda nada nem audita de novo', async () => {
    const antes = await banco.sql`SELECT count(*)::int AS n FROM audit_log`;
    await rodar0027();
    const depois = await banco.sql`SELECT count(*)::int AS n FROM audit_log`;
    expect(depois[0]!.n).toBe(antes[0]!.n);
  });
});
