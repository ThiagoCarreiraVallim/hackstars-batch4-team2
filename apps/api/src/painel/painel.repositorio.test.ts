// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { PainelRepositorioDrizzle } from './painel.repositorio';

describeComBanco('PainelRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new PainelRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());
  const escopo = {
    incluirSemDepartamento: false,
    vazio: false,
    inicio: new Date('2026-01-01T04:00:00Z'),
    fim: new Date('2026-12-01T04:00:00Z'),
  };

  it('lê veículos com último checklist, chamados, condutores e orçamento do seed', async () => {
    const veiculos = await repo.veiculos(escopo);
    expect(veiculos.length).toBeGreaterThan(10);
    const comChecklist = veiculos.find((v) => v.ultimoChecklistEm);
    expect(comChecklist?.ultimoChecklistEm).toBeInstanceOf(Date);
    expect((await repo.filiais(escopo)).length).toBeGreaterThan(0);
    expect((await repo.empresas()).length).toBe(3);
    expect(Array.isArray(await repo.chamados(escopo))).toBe(true);
    expect(
      (await repo.condutores({ ...escopo, veiculoId: veiculos[0]!.id })).length,
    ).toBeLessThanOrEqual(1);
    expect(
      Array.isArray(await repo.liberacoesAtivas(escopo, new Date('2026-11-28T12:00:00Z'))),
    ).toBe(true);
    expect(Array.isArray(await repo.multasComPrazo(escopo))).toBe(true);
    const orc = await repo.orcamento(escopo);
    expect(orc.length).toBeGreaterThan(0);
    expect(typeof orc[0]!.previsto).toBe('number');
  });
});
