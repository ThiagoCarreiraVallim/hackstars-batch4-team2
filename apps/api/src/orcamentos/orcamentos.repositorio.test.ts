// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { OrcamentosRepositorioDrizzle } from './orcamentos.repositorio';

describeComBanco('OrcamentosRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new OrcamentosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('orçamento 2026 do seed, filtros, upsert e atualização', async () => {
    const linhas = await repo.listar({ ano: 2026, origem: 'cartao_prime' });
    expect(linhas.length).toBeGreaterThan(0);
    expect(
      linhas.every((l) => l.origem === 'cartao_prime' && l.competencia.startsWith('2026-')),
    ).toBe(true);
    const ate = await repo.listar({ ano: 2026, ateMes: new Date('2026-03-01T00:00:00Z') });
    expect(ate.every((l) => l.competencia <= '2026-03')).toBe(true);
    const base = linhas[0]!;
    const agora = new Date();
    const salvo = await repo.salvar(
      {
        filialId: base.filialId,
        centroCustoId: base.centroCustoId,
        categoria: 'arla',
        origem: 'financeiro_local',
        competencia: new Date('2030-05-01T00:00:00Z'),
        previsto: 10,
      },
      'teste',
      agora,
    );
    expect(salvo).toMatchObject({ competencia: '2030-05', previsto: 10, realizado: null });
    const de_novo = await repo.salvar(
      {
        filialId: base.filialId,
        centroCustoId: base.centroCustoId,
        categoria: 'arla',
        origem: 'financeiro_local',
        competencia: new Date('2030-05-01T00:00:00Z'),
        previsto: 12,
        realizado: 5,
      },
      'teste',
      agora,
    );
    expect(de_novo).toMatchObject({ id: salvo.id, previsto: 12, realizado: 5 });
    expect(await repo.atualizar(salvo.id, { realizado: 7 }, 'teste', agora)).toMatchObject({
      realizado: 7,
    });
    expect(
      await repo.atualizar('00000000-0000-4000-8000-000000000000', { realizado: 1 }, 't', agora),
    ).toBeNull();
  });
});
