// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { AbastecimentosRepositorioDrizzle } from './abastecimentos.repositorio';
import { filtrosAbastecimentosSchema } from './abastecimentos.schema';

describeComBanco('AbastecimentosRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new AbastecimentosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());
  const f = (x: Record<string, unknown> = {}) => filtrosAbastecimentosSchema.parse(x);

  it('lista do seed com placa, recusas e filtro por código de bloqueio', async () => {
    const todos = await repo.listar(f());
    expect(todos.length).toBeGreaterThan(0);
    expect(todos[0]!.placa).toMatch(/^[A-Z]{3}/);
    // seed no formato do Prime: transação ligada ao posto, com produto e preço/L
    const comPosto = todos.find((a) => a.postoId);
    expect(comPosto?.postoCnpj).toMatch(/^\d{14}$/);
    expect(comPosto?.produtoPrime).toBeTruthy();
    const doPosto = await repo.listar(f({ postoId: comPosto!.postoId }));
    expect(doPosto.every((a) => a.postoId === comPosto!.postoId)).toBe(true);
    const recusados = await repo.listar(f({ status: 'recusado' }));
    expect(recusados.every((a) => a.status === 'recusado')).toBe(true);
    const codigo = recusados.find((a) => a.codigoBloqueio)?.codigoBloqueio;
    if (codigo) {
      const porCodigo = await repo.listar(f({ codigoBloqueio: codigo }));
      expect(porCodigo.every((a) => a.codigoBloqueio === codigo)).toBe(true);
    }
    const veiculo = todos[0]!;
    const doVeiculo = await repo.listar(
      f({ veiculoId: veiculo.veiculoId, filialId: veiculo.filialId }),
    );
    expect(doVeiculo.every((a) => a.veiculoId === veiculo.veiculoId)).toBe(true);
    expect(await repo.listar(f({ desde: '2000-01-01', ate: '2000-01-02' }))).toEqual([]);
  });

  it('linhas de consumo em ordem e regras ativas', async () => {
    const linhas = await repo.paraConsumo({});
    expect(linhas.length).toBeGreaterThan(0);
    expect(typeof linhas[0]!.litros).toBe('number');
    const regras = await repo.regrasAtivas();
    expect(regras.some((r) => r.escopo === 'geral')).toBe(true);
  });

  it('aplica o escopo da sessão pela filial e pelo setor do veículo', async () => {
    const todos = await repo.listar(f());
    const um = todos[0]!;
    const restricao = { filialIds: [um.filialId], vazio: false };
    const dela = await repo.listar(f(), restricao);
    expect(dela.length).toBeGreaterThan(0);
    expect(dela.every((a) => a.filialId === um.filialId)).toBe(true);
    const consumo = await repo.paraConsumo({}, restricao);
    expect(consumo.every((l) => l.filialId === um.filialId)).toBe(true);
    // setor que não existe: nada, mas registro de veículo sem setor continuaria passando
    const semSetor = await repo.listar(f(), {
      filialIds: [um.filialId],
      departamentoIds: ['00000000-0000-4000-8000-000000000000'],
      vazio: false,
    });
    expect(semSetor.length).toBeLessThanOrEqual(dela.length);
    expect(await repo.listar(f(), { vazio: true })).toEqual([]);
  });
});
