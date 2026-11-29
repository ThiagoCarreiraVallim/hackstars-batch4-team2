// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { PainelRepositorioDrizzle } from './painel.repositorio';

describeComBanco('PainelRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new PainelRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());
  const escopo = {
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

  it('aplica o escopo da sessão (filial e setores) nas consultas do painel', async () => {
    const todos = await repo.veiculos(escopo);
    const um = todos.find((v) => v.departamentoId)!;
    const restricao = {
      filialIds: [um.filialId],
      departamentoIds: [um.departamentoId!],
      incluirSemDepartamento: true as const,
      vazio: false,
    };
    const dele = await repo.veiculos({ ...escopo, restricao });
    expect(dele.map((v) => v.id)).toContain(um.id);
    expect(dele.every((v) => v.filialId === um.filialId)).toBe(true);
    expect(
      dele.every((v) => v.departamentoId === null || v.departamentoId === um.departamentoId),
    ).toBe(true);
    expect((await repo.filiais({ ...escopo, restricao })).map((f) => f.id)).toEqual([um.filialId]);
    // orçamento e filiais não têm setor: só a filial vale
    expect(
      (await repo.orcamento({ ...escopo, restricao })).every((o) => o.filialId === um.filialId),
    ).toBe(true);
    expect(
      (await repo.condutores({ ...escopo, restricao })).every((c) => c.filialId === um.filialId),
    ).toBe(true);
    expect(await repo.veiculos({ ...escopo, restricao: { vazio: true } })).toEqual([]);
    expect(await repo.chamados({ ...escopo, restricao: { vazio: true } })).toEqual([]);
  });
});
