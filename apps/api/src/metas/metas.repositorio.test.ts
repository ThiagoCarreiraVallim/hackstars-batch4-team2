// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, describe, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { MetasRepositorioDrizzle, paraResposta } from './metas.repositorio';
import { resolverRecorte } from './recorte';

describe('paraResposta', () => {
  it('data AAAA-MM-DD e padrão = sem filial e sem departamento', () => {
    const base = {
      id: 'm1',
      filialId: null,
      filial: null,
      departamentoId: null,
      departamento: null,
      competenciaInicio: new Date('2026-01-01T00:00:00Z'),
      combustivelLitrosMes: 300,
      manutencaoReaisMes: 1500,
      custoKmReais: 1.2,
      checklistEmDiaPct: 90,
      atualizadoPor: 'seed',
      atualizadoEm: new Date('2026-01-01T00:00:00Z'),
      simulado: true,
    };
    expect(paraResposta(base)).toMatchObject({ competenciaInicio: '2026-01-01', padrao: true });
    expect(paraResposta({ ...base, departamentoId: 'd1' }).padrao).toBe(false);
  });
});

describeComBanco('MetasRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new MetasRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('lê as metas do seed e a estrutura do recorte', async () => {
    const metas = await repo.listar({});
    expect(metas.some((m) => m.padrao && m.combustivelLitrosMes === 300)).toBe(true);
    const recorte = resolverRecorte({}, {}, new Date('2026-11-28T12:00:00Z'));
    const filiais = await repo.filiais(recorte);
    expect(filiais.length).toBeGreaterThan(0);
    const veiculos = await repo.veiculos(recorte);
    expect(veiculos.length).toBeGreaterThan(0);
    expect(
      Array.isArray(await repo.entregasChecklist([veiculos[0]!.id], recorte.inicio, recorte.fim)),
    ).toBe(true);
    expect((await repo.departamentos()).length).toBeGreaterThan(0);
  });

  it('salva por upsert na chave (filial, departamento, competência) com NULLS NOT DISTINCT', async () => {
    const dados = {
      filialId: null,
      departamentoId: null,
      competenciaInicio: new Date('2090-01-01T00:00:00Z'),
      combustivelLitrosMes: 310,
      manutencaoReaisMes: 1500,
      custoKmReais: 1.2,
      checklistEmDiaPct: 90,
    };
    const agora = new Date('2026-11-28T12:00:00Z');
    const a = await repo.salvar(dados, 'teste', agora);
    const b = await repo.salvar({ ...dados, combustivelLitrosMes: 320 }, 'teste', agora);
    expect(b.id).toBe(a.id);
    expect(b).toMatchObject({
      combustivelLitrosMes: 320,
      padrao: true,
      competenciaInicio: '2090-01-01',
    });
  });
});
