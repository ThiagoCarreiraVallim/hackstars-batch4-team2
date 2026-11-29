// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { AntesDepoisRepositorioDrizzle } from './antes-depois.repositorio';
import { AntesDepoisService } from './antes-depois.service';

const SEM_RESTRICAO = { incluirSemDepartamento: false, vazio: false };

describeComBanco('AntesDepoisRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new AntesDepoisRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('veículos, entregas e chamados do seed viram indicadores simulados', async () => {
    const veiculos = await repo.veiculos(SEM_RESTRICAO);
    expect(veiculos.length).toBeGreaterThan(0);
    const desde = new Date(Date.now() - 365 * 86_400_000);
    const checklists = await repo.checklists(
      veiculos.map((v) => v.id),
      desde,
    );
    expect(checklists.every((c) => veiculos.some((v) => v.id === c.veiculoId))).toBe(true);
    expect(await repo.checklists([], desde)).toEqual([]);
    const chamados = await repo.chamados(SEM_RESTRICAO, desde, new Date());
    expect(Array.isArray(chamados)).toBe(true);
    expect(await repo.veiculos({ ...SEM_RESTRICAO, vazio: true })).toEqual([]);
    expect(await repo.chamados({ ...SEM_RESTRICAO, vazio: true }, desde, new Date())).toEqual([]);

    const r = await new AntesDepoisService(repo, {}).indicadores(SEM_RESTRICAO);
    expect(r.checklistsEmDia.total).toBe(veiculos.length);
  });
});
