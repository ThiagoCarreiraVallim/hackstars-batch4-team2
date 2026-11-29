// Postgres real (DATABASE_URL_TESTE: banco local MIGRADO, só com dados sintéticos). Sem a
// variável, o bloco do banco fica `skipped`. Nunca aponte para um banco com dado real.
import { and, eq, inArray, sql as sqlTag } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { gerarExportSintetico } from './__fixtures__/prime-export';
import { createDb } from './client';
import { prepararCargaPrime } from './importar-prime-carga';
import { CIDADE_NAO_INFORMADA, gravarCargaPrime } from './importar-prime-gravar';
import type { ArquivoPrime, ArquivosPrime } from './importar-prime-pasta';
import {
  abastecimentos,
  auditLog,
  condutores,
  empresas,
  filiais,
  importacoes,
  postos,
  precosPostos,
  veiculos,
} from './schema';

const URL = process.env.DATABASE_URL_TESTE;
const CHAVE = 'chave-de-teste-com-mais-de-32-caracteres!!';
const CODIGO = 9001;

function arquivosDe(json: Record<string, unknown>): ArquivosPrime {
  const a = (nome: string): ArquivoPrime => ({ nome, sha256: '0'.repeat(64), json: json[nome] });
  const nomes = Object.keys(json);
  return {
    veiculos: a('json/veiculo.json'),
    condutores: a('json/condutor.json'),
    abastecimentos: nomes.filter((n) => n.includes('abastecimentos_')).map(a),
    precosRede: nomes.filter((n) => n.includes('precos_rede')).map(a),
    ilegiveis: [],
  };
}

describe('constantes', () => {
  it('cidade padrão de unidade do Prime', () => {
    expect(CIDADE_NAO_INFORMADA).toBe('Não informada');
  });
});

describe.skipIf(!URL)('gravarCargaPrime (Postgres real)', () => {
  const { db, sql } = createDb(URL ?? 'postgres://invalido', { max: 1 });
  afterAll(() => sql.end());
  const bruto = gerarExportSintetico({
    veiculos: 12,
    condutores: 8,
    meses: 3,
    abastecimentosPorMes: 40,
  });
  const carga = prepararCargaPrime(arquivosDe(bruto), {
    chave: CHAVE,
    codigoEmpresa: CODIGO,
    coletadoEmPadrao: new Date(),
  });
  const opcoes = {
    codigoEmpresa: CODIGO,
    grupo: 'tratormaq' as const,
    arquivoNome: 'teste sintético',
    sha256: 'a'.repeat(64),
    atorId: 'teste',
  };

  it('primeira e segunda carga: upsert idempotente, sem duplicar', async () => {
    await gravarCargaPrime(db, carga, { ...opcoes, agora: new Date() });
    const contar = async () => {
      const [e] = await db
        .select({ id: empresas.id })
        .from(empresas)
        .where(eq(empresas.codigoPrime, CODIGO));
      const [v] = await db
        .select({ n: sqlTag<number>`count(*)::int` })
        .from(veiculos)
        .where(eq(veiculos.empresaId, e!.id));
      const [a] = await db
        .select({ n: sqlTag<number>`count(*)::int` })
        .from(abastecimentos)
        .where(sqlTag`${abastecimentos.transacaoPrimeId} like ${`prime:${CODIGO}:%`}`);
      return { veiculos: v!.n, abastecimentos: a!.n };
    };
    const antes = await contar();
    const r = await gravarCargaPrime(db, carga, { ...opcoes, agora: new Date() });
    expect(await contar()).toEqual(antes);
    expect(r.veiculos.criados).toBe(0);
    expect(r.condutores.criados).toBe(0);
    expect(r.abastecimentos.criados).toBe(0);
    expect(r.abastecimentos.atualizados).toBe(120);
    expect(r.veiculos.atualizados).toBe(12);
    expect(antes.abastecimentos).toBe(120);
    // 12 do cadastro + 1 que só aparece no histórico
    expect(antes.veiculos).toBe(13);

    const [imp] = await db.select().from(importacoes).where(eq(importacoes.id, r.importacaoId));
    expect(imp).toMatchObject({
      fonte: 'prime',
      situacao: 'importada',
      linhasTotal: carga.linhasTotal,
    });
    const [audit] = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.acao, 'importacao.prime'), eq(auditLog.entidadeId, r.importacaoId)));
    expect(audit?.dados).toMatchObject({ anonimizado: true });
  });

  it('o banco só tem fictício: nenhum nome, CPF ou placa original', async () => {
    const [e] = await db
      .select({ id: empresas.id })
      .from(empresas)
      .where(eq(empresas.codigoPrime, CODIGO));
    const pessoas = await db.select().from(condutores).where(eq(condutores.empresaId, e!.id));
    const frota = await db.select().from(veiculos).where(eq(veiculos.empresaId, e!.id));
    const texto = JSON.stringify([pessoas, frota]);
    for (const c of bruto['json/condutor.json'] as Record<string, string | null>[]) {
      expect(texto).not.toContain(c.nm_condutor);
      if (c.cpf_condutor) expect(texto).not.toContain(c.cpf_condutor.replace(/\D/g, ''));
    }
    for (const v of bruto['json/veiculo.json'] as Record<string, string>[]) {
      expect(texto).not.toContain(v.placa_veiculo!.replace('-', ''));
    }
    expect(pessoas.every((p) => p.origemDado === 'prime_anonimizado' && !p.simulado)).toBe(true);
    expect(pessoas.some((p) => p.ativo === false && p.codigoPrime === 999)).toBe(true);
    const unidades = await db.select().from(filiais).where(eq(filiais.empresaId, e!.id));
    expect(unidades.map((f) => f.unidadePrime)).toEqual(
      expect.arrayContaining(['FIL01', 'FIL02-SERVICOS']),
    );
  });

  it('bloqueios, postos e preços', async () => {
    const recusados = await db
      .select()
      .from(abastecimentos)
      .where(
        and(
          eq(abastecimentos.status, 'recusado'),
          sqlTag`${abastecimentos.transacaoPrimeId} like ${`prime:${CODIGO}:%`}`,
        ),
      );
    expect(recusados.length).toBeGreaterThan(0);
    expect(recusados.every((a) => a.codigoBloqueio && a.mensagemPrime && a.motivoRecusa)).toBe(
      true,
    );
    const cnpjs = await db
      .select({ id: postos.id })
      .from(postos)
      .where(inArray(postos.nome, ['POSTO SINTETICO 1']));
    expect(cnpjs).toHaveLength(1);
    const precos = await db
      .select()
      .from(precosPostos)
      .where(eq(precosPostos.postoId, cnpjs[0]!.id));
    // um preço por produto vendido (o banco de teste pode ter coletas antigas do mesmo posto)
    expect(new Set(precos.map((p) => p.produto))).toEqual(
      new Set(['diesel_s10', 'etanol', 'gasolina']),
    );
  });

  it('código Prime de outra empresa aborta sem gravar', async () => {
    await expect(
      gravarCargaPrime(db, carga, { ...opcoes, grupo: 'araguaia', agora: new Date() }),
    ).rejects.toThrow(/já é da empresa "tratormaq"/);
    await expect(
      gravarCargaPrime(db, carga, {
        ...opcoes,
        codigoEmpresa: 9999,
        grupo: undefined,
        agora: new Date(),
      }),
    ).rejects.toThrow(/--grupo/);
  });
});
