// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { FechamentosRepositorioDrizzle } from './fechamentos.repositorio';

describeComBanco('FechamentosRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new FechamentosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('filiais da área, Prime e orçamento do mês e upsert do fechamento', async () => {
    const filiais = await repo.filiais({ incluirSemDepartamento: false, vazio: false });
    expect(filiais.length).toBeGreaterThan(0);
    expect(await repo.filiais({ incluirSemDepartamento: false, vazio: true })).toEqual([]);
    const ids = filiais.map((f) => f.id);

    // o seed tem orçamento de 2026 e abastecimentos de 2026
    const orcamento = await repo.orcamento('2026-03', ids);
    expect(orcamento.length).toBeGreaterThan(0);
    expect(orcamento[0]).toMatchObject({ area: expect.any(String), previsto: expect.any(Number) });
    const prime = await repo.prime('2026-10', ids);
    expect(prime.every((p) => typeof p.valor === 'number' && p.abastecimentos > 0)).toBe(true);
    expect(await repo.prime('2026-10', [])).toEqual([]);

    const mes = `${2100 + Math.floor(Math.random() * 800)}-0${1 + Math.floor(Math.random() * 9)}`;
    const agora = new Date();
    const base = {
      mes,
      filialId: ids[0]!,
      situacao: 'assinado' as const,
      totalPrime: 1_234.56,
      totalFaturas: 0,
      totalNotas: 10,
      divergencias: [{ tipo: 'falta_nota' as const, descricao: 'x', valor: 1 }],
      sha256: 'b'.repeat(64),
      assinadoPor: 'teste',
      assinadoEm: agora,
    };
    const salvo = await repo.salvar(base, agora);
    expect(salvo).toMatchObject({ mes, totalPrime: 1_234.56, sha256: 'b'.repeat(64) });
    const reaberto = await repo.salvar(
      { ...base, situacao: 'em_revisao', sha256: null, assinadoPor: null, assinadoEm: null },
      agora,
    );
    expect(reaberto).toMatchObject({ id: salvo.id, situacao: 'em_revisao', assinadoEm: null });
    const registros = await repo.registros(mes, [ids[0]!]);
    expect(registros).toHaveLength(1);
    expect(registros[0]!.divergencias).toEqual(base.divergencias);
  });
});
