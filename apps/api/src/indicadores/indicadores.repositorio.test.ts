// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
// Fixtures sintéticas numa filial nova (o filtro por filial isola dos dados do seed).
import {
  abastecimentos,
  departamentos,
  empresas,
  filiais,
  importacoes,
  orcamentos,
  subunidades,
  veiculos,
} from '@frota/db';
import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { DESENVOLVIMENTO } from '../auth/usuario-atual';
import { IndicadoresRepositorioDrizzle } from './indicadores.repositorio';
import type { FiltrosSql } from './indicadores.schema';
import { IndicadoresService } from './indicadores.service';

describeComBanco('IndicadoresRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const { db } = conexao;
  const repo = new IndicadoresRepositorioDrizzle(db);
  const s = sufixo();
  let filialId = '';
  let outraFilialId = '';
  let empresaId = '';
  let importacaoId = '';
  const veiculoIds: string[] = [];

  const filtros = (mais: Partial<FiltrosSql> = {}): FiltrosSql => ({
    inicio: new Date('2026-01-01T04:00:00Z'),
    fim: new Date('2026-03-01T04:00:00Z'),
    competenciaDe: new Date('2026-01-01T00:00:00Z'),
    competenciaFim: new Date('2026-03-01T00:00:00Z'),
    filialIds: [filialId],
    ...mais,
  });

  beforeAll(async () => {
    const [empresa] = await db.select().from(empresas).where(eq(empresas.codigo, 'amazonia'));
    empresaId = empresa!.id;
    const [f1, f2] = await db
      .insert(filiais)
      .values([
        { nome: `Teste C3 ${s}`, cidade: 'Cuiabá', empresaId, simulado: true },
        { nome: `Teste C3 outra ${s}`, cidade: 'Sinop', empresaId, simulado: true },
      ])
      .returning();
    filialId = f1!.id;
    outraFilialId = f2!.id;
    const [servicos] = await db
      .select()
      .from(departamentos)
      .where(eq(departamentos.codigo, 'servicos'));
    const vs = await db
      .insert(veiculos)
      .values([
        {
          placa: `TST${s.slice(0, 4).toUpperCase()}1`,
          marca: 'Teste',
          modelo: 'Sintético',
          filialId,
          empresaId,
          departamentoId: servicos!.id,
          vinculoPrime: 'locado',
          simulado: true,
        },
        {
          placa: `TST${s.slice(0, 4).toUpperCase()}2`,
          marca: 'Teste',
          modelo: 'Sintético',
          filialId,
          empresaId,
          simulado: true,
        },
      ])
      .returning();
    veiculoIds.push(...vs.map((v) => v.id));
    const [v1, v2] = vs;
    await db.insert(abastecimentos).values([
      // 23:30 de 31/01 em MT = 03:30 UTC de 01/02: conta em janeiro
      {
        veiculoId: v1!.id,
        ocorridoEm: new Date('2026-01-31T23:30:00-04:00'),
        posto: 'Posto Teste',
        litros: 20,
        valor: 100,
        combustivel: 'diesel',
        simulado: true,
      },
      {
        veiculoId: v2!.id,
        ocorridoEm: new Date('2026-02-10T10:00:00-04:00'),
        posto: 'Posto Teste',
        litros: 30,
        valor: 200,
        combustivel: 'gasolina',
        simulado: true,
      },
      {
        veiculoId: v1!.id,
        ocorridoEm: new Date('2026-01-15T10:00:00-04:00'),
        posto: 'Posto Teste',
        litros: 10,
        valor: 50,
        combustivel: 'diesel',
        status: 'recusado',
        mensagemPrime: 'Media/Km Veiculo em Restr',
        simulado: true,
      },
      {
        veiculoId: v2!.id,
        ocorridoEm: new Date('2026-02-15T10:00:00-04:00'),
        posto: 'Posto Teste',
        litros: 10,
        valor: 50,
        combustivel: 'gasolina',
        status: 'recusado',
        codigoBloqueio: 'capacidade_tanque',
        simulado: true,
      },
    ]);
    const [area] = await db
      .select()
      .from(subunidades)
      .where(and(eq(subunidades.tipo, 'centro_custo'), eq(subunidades.codigo, 'servicos')));
    const linha = {
      filialId,
      empresaId,
      centroCustoId: area!.id,
      origem: 'locadora' as const,
      competencia: new Date('2026-01-01T00:00:00Z'),
    };
    await db.insert(orcamentos).values([
      { ...linha, categoria: 'locacao_automovel', realizado: 300, simulado: true },
      { ...linha, categoria: 'locacao_manutencao_multa', realizado: 40, simulado: true },
      // combustível do orçamento fica de fora (vem do Prime)
      { ...linha, categoria: 'combustivel_gasolina', realizado: 999, simulado: true },
    ]);
  });

  afterAll(async () => {
    await db.delete(orcamentos).where(inArray(orcamentos.filialId, [filialId, outraFilialId]));
    await db.delete(abastecimentos).where(inArray(abastecimentos.veiculoId, veiculoIds));
    await db.delete(veiculos).where(inArray(veiculos.id, veiculoIds));
    await db.delete(filiais).where(inArray(filiais.id, [filialId, outraFilialId]));
    if (importacaoId) await db.delete(importacoes).where(eq(importacoes.id, importacaoId));
    await conexao.sql.end();
  });

  it('combustível: só aprovados, mês no fuso de Cuiabá, frota pelo vínculo do Prime', async () => {
    const porMes = await repo.combustivel(['mes'], filtros());
    expect(porMes.sort((a, b) => String(a.mes).localeCompare(String(b.mes)))).toEqual([
      { mes: '2026-01', valor: 100, litros: 20, quantidade: 1 },
      { mes: '2026-02', valor: 200, litros: 30, quantidade: 1 },
    ]);
    const porFrota = await repo.combustivel(['categoria', 'frota', 'combustivel'], filtros());
    expect(porFrota).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ categoria: 'combustivel', frota: 'locada', valor: 100 }),
        expect.objectContaining({ categoria: 'combustivel', frota: 'propria', valor: 200 }),
      ]),
    );
  });

  it('manutenção e locação pelo mapa de categorias; origem planilha ignora as simuladas', async () => {
    expect(await repo.origemPlanilha(filtros())).toEqual({ manutencao: false, locacao: false });
    const sim = await repo.custos(['categoria', 'frota', 'departamento'], filtros(), {
      manutencao: false,
      locacao: false,
    });
    expect(sim).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ categoria: 'locacao', frota: 'locada', valor: 300 }),
        expect.objectContaining({ categoria: 'manutencao', frota: 'locada', valor: 40 }),
      ]),
    );
    expect(sim).toHaveLength(2);
    expect(sim[0]!.departamento).toBe('Serviços');

    const [imp] = await db
      .insert(importacoes)
      .values({
        fonte: 'outro',
        arquivoNome: `custo-${s}.xlsx`,
        sha256: 'a'.repeat(64),
        enviadoPor: 'teste',
        simulado: true,
      })
      .returning();
    importacaoId = imp!.id;
    const [area] = await db
      .select()
      .from(subunidades)
      .where(and(eq(subunidades.tipo, 'centro_custo'), eq(subunidades.codigo, 'servicos')));
    await db.insert(orcamentos).values({
      filialId,
      empresaId,
      centroCustoId: area!.id,
      origem: 'locadora',
      competencia: new Date('2026-02-01T00:00:00Z'),
      categoria: 'locacao_caminhao',
      realizado: 500,
      simulado: false,
      importacaoId,
    });
    const planilha = await repo.origemPlanilha(filtros());
    expect(planilha).toEqual({ manutencao: false, locacao: true });
    const real = await repo.custos(['categoria'], filtros(), planilha);
    expect(real).toEqual(
      expect.arrayContaining([
        { categoria: 'locacao', valor: 500, litros: null },
        { categoria: 'manutencao', valor: 40, litros: null },
      ]),
    );
  });

  it('bloqueios: recusados com fallback do classificarBloqueioPrime', async () => {
    const service = new IndicadoresService(repo, () => ({ filialIds: [filialId] }));
    const r = await service.bloqueios(
      { de: '2026-01', ate: '2026-02', agrupar: 'regra' },
      DESENVOLVIMENTO,
    );
    expect(r.linhas).toEqual(
      expect.arrayContaining([
        { regra: 'media_km', regraRotulo: expect.any(String), quantidade: 1 },
        { regra: 'capacidade_tanque', regraRotulo: 'Capacidade do tanque excedida', quantidade: 1 },
      ]),
    );
  });

  it('escopo da sessão (C4) restringe além da query: interseção vazia = sem linhas', async () => {
    const service = new IndicadoresService(repo, () => ({ filialIds: [outraFilialId] }));
    const r = await service.gastos(
      { de: '2026-01', ate: '2026-02', agrupar: 'mes', filialId },
      DESENVOLVIMENTO,
    );
    expect(r.linhas).toEqual([]);
    const soEscopo = await service.gastos(
      { de: '2026-01', ate: '2026-02', agrupar: 'mes' },
      DESENVOLVIMENTO,
    );
    expect(soEscopo.linhas).toEqual([]);
    const proprio = new IndicadoresService(repo, () => ({ filialIds: [filialId] }));
    const g = await proprio.gastos(
      { de: '2026-01', ate: '2026-02', agrupar: 'mes,categoria' },
      DESENVOLVIMENTO,
    );
    expect(g.origem).toEqual({ combustivel: 'prime', manutencao: 'simulado', locacao: 'planilha' });
    expect(g.linhas[0]).toMatchObject({ mes: '2026-01' });
  });

  it('todas as dimensões juntas e filtro por cidade sem acento rodam no SQL', async () => {
    const service = new IndicadoresService(repo, () => ({}));
    const g = await service.gastos(
      {
        de: '2026-01',
        ate: '2026-02',
        agrupar: 'mes,empresa,cidade,filial,departamento,categoria,combustivel,frota',
        cidade: 'CUIABA',
        filialId,
      },
      DESENVOLVIMENTO,
    );
    expect(g.linhas.length).toBeGreaterThan(0);
    expect(g.linhas[0]).toMatchObject({ cidade: 'Cuiabá', filialId });
    const b = await service.bloqueios(
      {
        de: '2026-01',
        ate: '2026-02',
        agrupar: 'mes,empresa,cidade,filial,departamento,regra,veiculo,condutor',
        filialId,
      },
      DESENVOLVIMENTO,
    );
    expect(b.linhas).toHaveLength(2);
    expect(b.linhas[0]).toMatchObject({ condutor: 'Sem condutor', condutorId: null });
    expect(b.linhas[0]).not.toHaveProperty('cpf');
  });

  it('base por empresa e opções dos filtros', async () => {
    const lista = await repo.empresas(filtros({ empresaIds: [empresaId] }));
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({
      empresa: expect.any(String),
      abastecimentos: 2,
      gasto: 300,
      bloqueios: 2,
    });
    expect(lista[0]!.veiculos).toBe(2);
    expect(lista[0]!.locados + lista[0]!.proprios).toBe(2);
    const opcoes = await repo.opcoes({ filialIds: [filialId] });
    expect(opcoes.filiais.map((f) => f.id)).toEqual([filialId]);
    expect(opcoes.empresas.length).toBe(3);
    expect(opcoes.departamentos.length).toBeGreaterThan(0);
  });
});
