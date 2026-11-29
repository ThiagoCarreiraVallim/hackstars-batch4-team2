// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
// Dados sintéticos em 2031 numa cidade inventada; apagados no fim.
import { abastecimentos, postos, precosPostos, veiculos } from '@frota/db';
import { eq, inArray, isNotNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { EconomiaRepositorioDrizzle } from './economia.repositorio';

describe('EconomiaRepositorioDrizzle (unidade)', () => {
  it('escopo com lista vazia não consulta nada fora do escopo (fail-closed)', async () => {
    let onde: unknown;
    const cadeia = {
      from: () => cadeia,
      innerJoin: () => cadeia,
      leftJoin: () => cadeia,
      where: (w: unknown) => {
        onde = w;
        return cadeia;
      },
      groupBy: async () => [],
    };
    const repo = new EconomiaRepositorioDrizzle({ select: () => cadeia } as never);
    const r = await repo.grupos({ inicio: new Date(0), fim: new Date(1) }, { filialIds: [] });
    expect(r).toEqual([]);
    expect(onde).toBeDefined();
  });
});

describeComBanco('EconomiaRepositorioDrizzle (Postgres)', () => {
  const conexao = conectarTeste();
  const repo = new EconomiaRepositorioDrizzle(conexao.db);
  const s = sufixo();
  const cidade = `Cidade Teste ${s}`;
  const recorte = {
    inicio: new Date('2031-01-01T04:00:00Z'),
    fim: new Date('2031-03-01T04:00:00Z'),
  };
  let veiculo: { id: string; filialId: string; departamentoId: string | null };
  let postoId: string;
  const abIds: string[] = [];

  beforeAll(async () => {
    const [v] = await conexao.db
      .select({
        id: veiculos.id,
        filialId: veiculos.filialId,
        departamentoId: veiculos.departamentoId,
      })
      .from(veiculos)
      .where(isNotNull(veiculos.filialId))
      .limit(1);
    veiculo = v as typeof veiculo;
    const cnpj = String(Date.now()).padStart(14, '9').slice(-14);
    const [p] = await conexao.db
      .insert(postos)
      .values({ cnpj, nome: `Posto Teste ${s}`, cidade, simulado: true })
      .returning({ id: postos.id });
    postoId = p!.id;
    await conexao.db.insert(precosPostos).values([
      // o preço antigo não vale: fica o mais recente
      {
        postoId,
        produto: 'gasolina',
        preco: 4.0,
        atualizadoEm: new Date('2031-01-01T10:00:00Z'),
        coletadoEm: new Date('2031-01-01'),
        simulado: true,
      },
      {
        postoId,
        produto: 'gasolina',
        preco: 5.5,
        atualizadoEm: new Date('2031-02-01T10:00:00Z'),
        coletadoEm: new Date('2031-02-01'),
        simulado: true,
      },
    ]);
    const base = {
      veiculoId: veiculo.id,
      posto: `Posto Teste ${s}`,
      combustivel: 'gasolina' as const,
      produtoPrime: 'GASOLINA COMUM',
      precoLitro: 6.25,
      simulado: true,
    };
    const linhas = await conexao.db
      .insert(abastecimentos)
      .values([
        // 23:30 de 31/01 em Cuiabá (03:30 UTC de 01/02): conta em janeiro
        { ...base, ocorridoEm: new Date('2031-02-01T03:30:00Z'), cidade, litros: 10, valor: 62.5 },
        { ...base, ocorridoEm: new Date('2031-01-10T12:00:00Z'), cidade, litros: 30, valor: 187.5 },
        // sem cidade no abastecimento: usa a do posto
        {
          ...base,
          ocorridoEm: new Date('2031-02-10T12:00:00Z'),
          cidade: null,
          postoId,
          litros: 20,
          valor: 125,
        },
        // recusado não entra
        {
          ...base,
          ocorridoEm: new Date('2031-02-11T12:00:00Z'),
          cidade,
          litros: 99,
          valor: 999,
          status: 'recusado',
        },
      ])
      .returning({ id: abastecimentos.id });
    abIds.push(...linhas.map((l) => l.id));
  });

  afterAll(async () => {
    if (abIds.length)
      await conexao.db.delete(abastecimentos).where(inArray(abastecimentos.id, abIds));
    if (postoId) {
      await conexao.db.delete(precosPostos).where(eq(precosPostos.postoId, postoId));
      await conexao.db.delete(postos).where(eq(postos.id, postoId));
    }
    await conexao.sql.end();
  });

  const daCidade = <T extends { cidade: string | null }>(g: T[]) =>
    g.filter((x) => x.cidade === cidade);

  it('agrupa aprovados por mês de Cuiabá e cidade (abastecimento ou posto)', async () => {
    const g = daCidade(await repo.grupos({ ...recorte, filialIds: [veiculo.filialId] }, {}));
    const porMes = Object.fromEntries(g.map((x) => [x.mes, x]));
    expect(Object.keys(porMes).sort()).toEqual(['2031-01', '2031-02']);
    expect(porMes['2031-01']).toMatchObject({
      litros: 40,
      valor: 250,
      quantidade: 2,
      precoLitro: 6.25,
      combustivel: 'gasolina',
    });
    expect(porMes['2031-02']).toMatchObject({ litros: 20, valor: 125, quantidade: 1 });
  });

  it('aplica o escopo da sessão junto com o filtro (interseção)', async () => {
    const outra = '00000000-0000-4000-8000-000000000999';
    expect(daCidade(await repo.grupos(recorte, { filialIds: [outra] }))).toEqual([]);
    expect(daCidade(await repo.grupos(recorte, { filialIds: [] }))).toEqual([]);
    expect(
      daCidade(
        await repo.grupos({ ...recorte, filialIds: [outra] }, { filialIds: [veiculo.filialId] }),
      ),
    ).toEqual([]);
    expect(
      daCidade(await repo.grupos(recorte, { filialIds: [veiculo.filialId] })).length,
    ).toBeGreaterThan(0);
  });

  it('preço de hoje da rede: o mais recente de cada posto e produto', async () => {
    const precos = (await repo.precosRede()).filter((p) => p.cidade === cidade);
    expect(precos).toEqual([
      { cidade, produto: 'gasolina', preco: 5.5, posto: `Posto Teste ${s}` },
    ]);
  });
});
