// Postgres real: com DATABASE_URL_TESTE (servidor local do docker-compose ou o serviço da CI),
// cada bloco cria um banco descartável, migra (e roda o seed simulado), testa e apaga. Sem a
// variável, os blocos do banco ficam `skipped`. Só dado sintético; nunca aponte para dado real.
import { readFileSync } from 'node:fs';
import { CIDADES_UNIDADES } from '@frota/domain';
import { and, eq, inArray, like, sql as sqlTag } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarBancoTemporario } from './__fixtures__/banco-temporario';
import { gerarExportSintetico } from './__fixtures__/prime-export';
import type { Db } from './client';
import { prepararCargaPrime } from './importar-prime-carga';
import {
  AVISO_UNIDADE_INEXISTENTE,
  CIDADE_NAO_INFORMADA,
  ErroCargaPrime,
  ORIGEM_PRIME,
  SEM_UNIDADE,
  gravarCargaPrime,
  mudancas,
} from './importar-prime-gravar';
import type { ArquivoPrime, ArquivosPrime } from './importar-prime-pasta';
import {
  abastecimentos,
  auditLog,
  condutores,
  departamentos,
  empresas,
  filiais,
  importacoes,
  postos,
  precosPostos,
  veiculos,
} from './schema';
import { aplicarSeedSimulado } from './seed-aplicar';
import { CODIGO_PRIME_SEED } from './seed-prime';

const URL_BASE = process.env.DATABASE_URL_TESTE;
const CHAVE = 'chave-de-teste-com-mais-de-32-caracteres!!';

type Export = Record<string, unknown>;
type Relatorio = { tabelas: { linhas: Record<string, unknown>[] }[] };

function arquivosDe(json: Export, extras: ArquivoPrime[] = []): ArquivosPrime {
  const a = (nome: string): ArquivoPrime => ({ nome, sha256: '0'.repeat(64), json: json[nome] });
  const nomes = Object.keys(json);
  return {
    veiculos: a('json/veiculo.json'),
    condutores: a('json/condutor.json'),
    abastecimentos: [...nomes.filter((n) => n.includes('abastecimentos_')).map(a), ...extras],
    precosRede: nomes.filter((n) => n.includes('precos_rede')).map(a),
    ilegiveis: [],
  };
}
/** Chave por empresa: o export sintético repete placas e CPFs, e com a mesma chave as
 * empresas dividiriam veículos e pessoas (o caso EMPRESTADO). */
const preparar = (arquivos: ArquivosPrime, codigoEmpresa: number) =>
  prepararCargaPrime(arquivos, {
    chave: `${CHAVE}-${codigoEmpresa}`,
    codigoEmpresa,
    coletadoEmPadrao: new Date(),
  });
const opcoes = (codigoEmpresa: number, grupo: 'amazonia' | 'araguaia' | 'tratormaq') => ({
  codigoEmpresa,
  grupo,
  arquivoNome: 'teste sintético',
  sha256: 'a'.repeat(64),
  atorId: 'teste',
});
const relatorioDe = (e: Export) =>
  e[Object.keys(e).find((n) => n.includes('abastecimentos_'))!] as Relatorio;
const empresaId = async (db: Db, codigoPrime: number) => {
  const [e] = await db
    .select({ id: empresas.id })
    .from(empresas)
    .where(eq(empresas.codigoPrime, codigoPrime));
  return e!.id;
};

describe('funções puras da gravação', () => {
  it('cidade padrão de unidade do Prime', () => {
    expect(CIDADE_NAO_INFORMADA).toBe('Não informada');
  });

  it('a migração 0012 traz o mesmo mapa de cidades do domain', () => {
    const sqlMigracao = readFileSync(
      new URL('../drizzle/0012_cidades_unidades_amaz.sql', import.meta.url),
      'utf8',
    );
    const pares = [...sqlMigracao.matchAll(/\('(AMAZ\d+)', '([^']+)'\)/g)].map((m) => [m[1], m[2]]);
    expect(Object.fromEntries(pares)).toEqual(
      Object.fromEntries(Object.entries(CIDADES_UNIDADES).map(([c, { cidade }]) => [c, cidade])),
    );
  });

  it('mudancas: só campos que existem antes, valor só dos liberados', () => {
    const m = mudancas(
      { situacao: 'ativo', nome: 'Pessoa Fictícia', ano: 2020, quando: new Date(1) },
      { situacao: 'inativo', nome: 'Outra Fictícia', ano: 2020, quando: new Date(1), novo: 1 },
      ['situacao'],
    );
    expect(m).toEqual({
      campos: ['situacao', 'nome'],
      valores: { situacao: { antes: 'ativo', depois: 'inativo' } },
    });
  });
});

describe.skipIf(!URL_BASE)('gravarCargaPrime (Postgres real)', () => {
  let banco: Awaited<ReturnType<typeof criarBancoTemporario>>;
  let db: Db;
  beforeAll(async () => {
    banco = await criarBancoTemporario(URL_BASE!, { seed: true });
    db = banco.db;
  }, 120_000);
  afterAll(() => banco?.descartar());

  describe('carga completa (tratormaq)', () => {
    const CODIGO = 9001;
    const bruto = gerarExportSintetico({
      veiculos: 12,
      condutores: 8,
      meses: 3,
      abastecimentosPorMes: 40,
    });
    const carga = preparar(arquivosDe(bruto), CODIGO);

    it('primeira e segunda carga: upsert idempotente, sem duplicar', async () => {
      await gravarCargaPrime(db, carga, { ...opcoes(CODIGO, 'tratormaq'), agora: new Date() });
      const contar = async () => {
        const id = await empresaId(db, CODIGO);
        const [v] = await db
          .select({ n: sqlTag<number>`count(*)::int` })
          .from(veiculos)
          .where(eq(veiculos.empresaId, id));
        const [a] = await db
          .select({ n: sqlTag<number>`count(*)::int` })
          .from(abastecimentos)
          .where(like(abastecimentos.transacaoPrimeId, `prime:${CODIGO}:%`));
        return { veiculos: v!.n, abastecimentos: a!.n };
      };
      const antes = await contar();
      const r = await gravarCargaPrime(db, carga, {
        ...opcoes(CODIGO, 'tratormaq'),
        agora: new Date(),
      });
      expect(await contar()).toEqual(antes);
      expect(r.veiculos.criados).toBe(0);
      expect(r.veiculos.soNoHistorico).toBe(0);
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
        linhasValidas: carga.linhasTotal - carga.erros.length,
      });
      expect(imp!.avisos.length).toBe(Math.min(500, carga.avisos.length));
      const [audit] = await db
        .select()
        .from(auditLog)
        .where(and(eq(auditLog.acao, 'importacao.prime'), eq(auditLog.entidadeId, r.importacaoId)));
      expect(audit?.dados).toMatchObject({ pseudonimizado: true });
    });

    it('o banco só tem fictício: cadastros, transações, importações e audit_log', async () => {
      const id = await empresaId(db, CODIGO);
      const pessoas = await db.select().from(condutores).where(eq(condutores.empresaId, id));
      const frota = await db.select().from(veiculos).where(eq(veiculos.empresaId, id));
      const transacoes = await db
        .select()
        .from(abastecimentos)
        .where(like(abastecimentos.transacaoPrimeId, `prime:${CODIGO}:%`));
      const imps = await db
        .select({ erros: importacoes.erros, avisos: importacoes.avisos })
        .from(importacoes)
        .where(eq(importacoes.fonte, 'prime'));
      const trilha = await db.select().from(auditLog);
      const texto = JSON.stringify([pessoas, frota, transacoes, imps, trilha]);
      const originais: string[] = [];
      for (const c of bruto['json/condutor.json'] as Record<string, string | null>[]) {
        originais.push(c.nm_condutor!, String(c.cnh_condutor).padStart(11, '0'));
        if (c.cpf_condutor) originais.push(c.cpf_condutor, c.cpf_condutor.replace(/\D/g, ''));
        if (c.tel_condutor) originais.push(c.tel_condutor, c.tel_condutor.replace(/\D/g, ''));
        if (c.email_condutor) originais.push(c.email_condutor);
      }
      for (const v of bruto['json/veiculo.json'] as Record<string, string | null>[]) {
        originais.push(v.placa_veiculo!, v.placa_veiculo!.replace('-', ''), v.nm_cartao_veiculo!);
        if (v.chassi_veiculo !== 'INDISPONIVEL') originais.push(v.chassi_veiculo!);
        if (v.renavam_veiculo) originais.push(v.renavam_veiculo);
      }
      originais.push('CONDUTOR SO NO HISTORICO', '99988877766');
      for (const o of originais) expect(texto, o).not.toContain(o);
      expect(pessoas.every((p) => p.origemDado === ORIGEM_PRIME && !p.simulado)).toBe(true);
      expect(pessoas.some((p) => p.ativo === false && p.codigoPrime === 999)).toBe(true);
      const unidades = await db.select().from(filiais).where(eq(filiais.empresaId, id));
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
            like(abastecimentos.transacaoPrimeId, `prime:${CODIGO}:%`),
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
      expect(new Set(precos.map((p) => p.produto))).toEqual(
        new Set(['diesel_s10', 'etanol', 'gasolina']),
      );
    });

    it('código Prime de outra empresa aborta sem gravar', async () => {
      await expect(
        gravarCargaPrime(db, carga, { ...opcoes(CODIGO, 'araguaia'), agora: new Date() }),
      ).rejects.toThrow(ErroCargaPrime);
      await expect(
        gravarCargaPrime(db, carga, {
          ...opcoes(9999, 'tratormaq'),
          grupo: undefined,
          agora: new Date(),
        }),
      ).rejects.toThrow(/--grupo/);
    });
  });

  describe('troca de placa, arquivo repetido e edição manual (araguaia)', () => {
    const CODIGO = 9003;
    const bruto = gerarExportSintetico({
      veiculos: 4,
      condutores: 3,
      meses: 1,
      abastecimentosPorMes: 8,
    });
    const frota = bruto['json/veiculo.json'] as Record<string, unknown>[];
    // veículo 0 tem placa no modelo antigo (ZZA-1000); veículo 2 também (ZZC-1002)
    const placaAntiga = String(frota[0]!.placa_veiculo);
    expect(placaAntiga).toBe('ZZA-1000');
    const linhas = relatorioDe(bruto).tabelas[0]!.linhas;
    linhas[1]!.placa = placaAntiga;
    linhas[2]!.placa = placaAntiga;
    const idPorPlaca = async (tx: string) => {
      const [a] = await db
        .select({ veiculoId: abastecimentos.veiculoId })
        .from(abastecimentos)
        .where(eq(abastecimentos.transacaoPrimeId, `prime:${CODIGO}:${tx}`));
      return a!.veiculoId;
    };

    it('placa antiga → Mercosul, placa nova com o mesmo chassi e o mesmo mês em dois arquivos', async () => {
      await gravarCargaPrime(db, preparar(arquivosDe(bruto), CODIGO), {
        ...opcoes(CODIGO, 'araguaia'),
        agora: new Date(),
      });
      const id = await empresaId(db, CODIGO);
      const contar = async () =>
        (await db.select({ id: veiculos.id }).from(veiculos).where(eq(veiculos.empresaId, id)))
          .length;
      const antes = await contar();
      const veiculoDaPlaca = await idPorPlaca(String(linhas[1]!.codAbastecimento));

      // carga 2: o Prime trocou ZZA-1000 por ZZA1A00; as transações novas vêm com a placa
      // nova, as antigas continuam com a antiga; uma transação chega com placa desconhecida
      // mas com o chassi do veículo 2; e o mesmo mês vem repetido num arquivo mais novo
      const segunda = structuredClone(bruto);
      const frota2 = segunda['json/veiculo.json'] as Record<string, unknown>[];
      frota2[0]!.placa_veiculo = 'ZZA1A00';
      // veículo 3 ganhou uma placa sem relação com a antiga (mesmo cod_veiculo e chassi)
      frota2[3]!.placa_veiculo = 'ZZK5K55';
      const novas = structuredClone(relatorioDe(bruto));
      for (const [i, l] of novas.tabelas[0]!.linhas.entries()) {
        l.codAbastecimento = String(90_000 + i);
        if (l.placa === placaAntiga) l.placa = 'ZZA1A00';
      }
      novas.tabelas[0]!.linhas[3]!.placa = 'ZZW7W77';
      novas.tabelas[0]!.linhas[3]!.chassi = frota[2]!.chassi_veiculo;
      const nomeRepetido = 'json/abastecimentos_2025-01-01_2025-01-31 (copia).json';
      const extras: ArquivoPrime[] = [
        { nome: 'json/abastecimentos_2025-02-01_2025-02-28.json', sha256: '', json: novas },
        {
          nome: nomeRepetido,
          sha256: '',
          json: structuredClone(relatorioDe(bruto)),
          modificadoEm: new Date(),
        },
      ];
      const carga2 = preparar(arquivosDe(segunda, extras), CODIGO);
      expect(carga2.duplicadas).toBe(8);
      const r = await gravarCargaPrime(db, carga2, {
        ...opcoes(CODIGO, 'araguaia'),
        agora: new Date(),
      });
      expect(r.veiculos.criados).toBe(0);
      expect(r.veiculos.soNoHistorico).toBe(0);
      expect(await contar()).toBe(antes);
      // antigas, novas e a da placa desconhecida: todas no veículo certo
      expect(await idPorPlaca(String(linhas[2]!.codAbastecimento))).toBe(veiculoDaPlaca);
      expect(await idPorPlaca('90001')).toBe(veiculoDaPlaca);
      const [v2] = await db
        .select({ id: veiculos.id })
        .from(veiculos)
        .where(and(eq(veiculos.empresaId, id), eq(veiculos.codigoPrime, 3)));
      expect(await idPorPlaca('90003')).toBe(v2!.id);
      const [v3] = await db
        .select({ id: veiculos.id })
        .from(veiculos)
        .where(and(eq(veiculos.empresaId, id), eq(veiculos.codigoPrime, 4)));
      const [mudou] = await db
        .select()
        .from(auditLog)
        .where(and(eq(auditLog.acao, 'veiculo.atualizado'), eq(auditLog.entidadeId, v3!.id)));
      // a troca fica registrada sem placa nem chave
      expect(mudou!.dados).toMatchObject({ campos: ['placaNoPrime'], mudancas: {} });
    });

    it('km só sobe, cadastro de fora do Prime não muda e mudança relevante vai para o audit_log', async () => {
      const id = await empresaId(db, CODIGO);
      const [v0] = await db
        .select()
        .from(veiculos)
        .where(and(eq(veiculos.empresaId, id), eq(veiculos.codigoPrime, 1)));
      const [v1] = await db
        .select()
        .from(veiculos)
        .where(and(eq(veiculos.empresaId, id), eq(veiculos.codigoPrime, 2)));
      await db.update(veiculos).set({ kmAtual: 999_999 }).where(eq(veiculos.id, v0!.id));
      await db
        .update(veiculos)
        .set({ origemDado: 'sistema', marca: 'EDITADA NA TELA' })
        .where(eq(veiculos.id, v1!.id));
      const terceira = structuredClone(bruto);
      const frota3 = terceira['json/veiculo.json'] as Record<string, unknown>[];
      frota3[0]!.placa_veiculo = 'ZZA1A00';
      frota3[0]!.subunidade = 'FIL02 - COMERCIAL';
      frota3[0]!.unidade = 'FIL02';
      const r = await gravarCargaPrime(db, preparar(arquivosDe(terceira), CODIGO), {
        ...opcoes(CODIGO, 'araguaia'),
        agora: new Date(),
      });
      expect(r.veiculos.preservados).toBe(1);
      const [depois0] = await db.select().from(veiculos).where(eq(veiculos.id, v0!.id));
      const [depois1] = await db.select().from(veiculos).where(eq(veiculos.id, v1!.id));
      expect(depois0!.kmAtual).toBe(999_999);
      expect(depois1).toMatchObject({ marca: 'EDITADA NA TELA', origemDado: 'sistema' });
      const trilha = await db
        .select()
        .from(auditLog)
        .where(
          and(
            eq(auditLog.acao, 'veiculo.atualizado'),
            eq(auditLog.entidadeId, v0!.id),
            sqlTag`${auditLog.dados}->>'importacaoId' = ${r.importacaoId}`,
          ),
        );
      expect(trilha).toHaveLength(1);
      expect(trilha[0]!.origem).toBe('importacao');
      const dados = trilha[0]!.dados as {
        campos: string[];
        mudancas: Record<string, { antes: unknown; depois: unknown }>;
      };
      expect(dados.campos).toEqual(expect.arrayContaining(['filialId', 'centroCustoId']));
      expect(dados.mudancas.filialId).toEqual({ antes: v0!.filialId, depois: depois0!.filialId });
      expect(JSON.stringify(dados)).not.toContain(depois0!.placa);
    });
  });

  describe('seed simulado + carga real + seed de novo (amazonia)', () => {
    const CODIGO = 9002;
    // códigos 1..N e 100+i: os mesmos que o seed usava antes da faixa reservada
    const bruto = gerarExportSintetico({ veiculos: 6, condutores: 4, meses: 1 });

    it('unidade com o nome de uma filial simulada aborta sem gravar', async () => {
      const [simulada] = await db
        .select({ unidade: filiais.unidadePrime })
        .from(filiais)
        .innerJoin(empresas, eq(empresas.id, filiais.empresaId))
        .where(and(eq(empresas.codigo, 'amazonia'), eq(filiais.simulado, true)))
        .limit(1);
      const colide = structuredClone(bruto);
      (colide['json/veiculo.json'] as Record<string, unknown>[])[0]!.unidade = simulada!.unidade;
      await expect(
        gravarCargaPrime(db, preparar(arquivosDe(colide), CODIGO), {
          ...opcoes(CODIGO, 'amazonia'),
          agora: new Date(),
        }),
      ).rejects.toThrow(/filial simulada/);
    });

    it('não falha nem mistura', async () => {
      const seedAntes = await db
        .select({ id: veiculos.id, codigo: veiculos.codigoPrime, km: veiculos.kmAtual })
        .from(veiculos)
        .where(eq(veiculos.simulado, true))
        .orderBy(veiculos.id);
      expect(seedAntes.every((v) => v.codigo! > CODIGO_PRIME_SEED.veiculos)).toBe(true);
      const r = await gravarCargaPrime(db, preparar(arquivosDe(bruto), CODIGO), {
        ...opcoes(CODIGO, 'amazonia'),
        agora: new Date(),
      });
      expect(r.veiculos.criados).toBe(6);
      expect(r.condutores.criados).toBe(4);
      expect(r.veiculos.preservados + r.condutores.preservados).toBe(0);
      await aplicarSeedSimulado(db);

      const seedDepois = await db
        .select({ id: veiculos.id, codigo: veiculos.codigoPrime, km: veiculos.kmAtual })
        .from(veiculos)
        .where(eq(veiculos.simulado, true))
        .orderBy(veiculos.id);
      expect(seedDepois).toEqual(seedAntes);
      const id = await empresaId(db, CODIGO);
      const reais = await db
        .select()
        .from(veiculos)
        .where(and(eq(veiculos.empresaId, id), eq(veiculos.origemDado, ORIGEM_PRIME)));
      // 6 do cadastro + 1 só do histórico, nenhum simulado
      expect(reais).toHaveLength(7);
      expect(reais.every((v) => !v.simulado && v.codigoPrime! < CODIGO_PRIME_SEED.veiculos)).toBe(
        true,
      );
      const pessoasSeed = await db
        .select({ codigo: condutores.codigoPrime, origem: condutores.origemDado })
        .from(condutores)
        .where(eq(condutores.simulado, true));
      expect(
        pessoasSeed.every(
          (p) => p.origem === 'simulado' && p.codigo! >= CODIGO_PRIME_SEED.condutores,
        ),
      ).toBe(true);
      // seed de novo depois da segunda carga também passa
      await gravarCargaPrime(db, preparar(arquivosDe(bruto), CODIGO), {
        ...opcoes(CODIGO, 'amazonia'),
        agora: new Date(),
      });
      await expect(aplicarSeedSimulado(db)).resolves.toMatch(/Seed simulado OK/);
    });
  });

  describe('cidades das unidades AMAZ e setor Diretoria (amazonia)', () => {
    const CODIGO = 9002;
    const bruto = gerarExportSintetico({ veiculos: 4, condutores: 2, meses: 1 });
    const frota = bruto['json/veiculo.json'] as Record<string, unknown>[];
    Object.assign(frota[0]!, { unidade: 'AMAZ03', subunidade: 'AMAZ03 - SERVICOS' });
    Object.assign(frota[1]!, { unidade: 'AMAZ08', subunidade: 'AMAZ08 - SERVICOS' });
    Object.assign(frota[2]!, { unidade: 'AMAZ04', subunidade: 'AMAZ04 - DIRETORIA' });
    const carregar = () =>
      gravarCargaPrime(db, preparar(arquivosDe(bruto), CODIGO), {
        ...opcoes(CODIGO, 'amazonia'),
        agora: new Date(),
      });
    const filialDe = async (unidade: string) => {
      const id = await empresaId(db, CODIGO);
      const [f] = await db
        .select()
        .from(filiais)
        .where(and(eq(filiais.empresaId, id), eq(filiais.unidadePrime, unidade)));
      return f;
    };
    const veiculoDe = async (codigoPrime: number) => {
      const id = await empresaId(db, CODIGO);
      const [v] = await db
        .select({ filialId: veiculos.filialId, departamento: departamentos.codigo })
        .from(veiculos)
        .leftJoin(departamentos, eq(departamentos.id, veiculos.departamentoId))
        .where(and(eq(veiculos.empresaId, id), eq(veiculos.codigoPrime, codigoPrime)));
      return v!;
    };

    it('AMAZ03 com Sorriso, AMAZ08 vira aviso sem filial e Diretoria é Administrativo', async () => {
      const r = await carregar();
      expect(await filialDe('AMAZ03')).toMatchObject({ cidade: 'Sorriso', uf: 'MT' });
      expect(await filialDe('AMAZ04')).toMatchObject({ cidade: 'Sinop' });
      expect(await filialDe('AMAZ08')).toBeUndefined();
      const semUnidade = await filialDe(SEM_UNIDADE);
      expect(semUnidade!.cidade).toBe(CIDADE_NAO_INFORMADA);
      expect((await veiculoDe(2)).filialId).toBe(semUnidade!.id);
      expect((await veiculoDe(3)).departamento).toBe('administrativo');
      const [imp] = await db.select().from(importacoes).where(eq(importacoes.id, r.importacaoId));
      const avisos = imp!.avisos.filter((a) => a.mensagem.includes(AVISO_UNIDADE_INEXISTENTE));
      expect(avisos).toEqual([
        expect.objectContaining({ mensagem: expect.stringContaining('(AMAZ08)') }),
      ]);
    });

    it('cidade corrigida não é sobrescrita; "não informada" é preenchida', async () => {
      const amaz03 = await filialDe('AMAZ03');
      const amaz04 = await filialDe('AMAZ04');
      await db
        .update(filiais)
        .set({ cidade: CIDADE_NAO_INFORMADA })
        .where(eq(filiais.id, amaz03!.id));
      await db
        .update(filiais)
        .set({ cidade: 'Cidade Corrigida' })
        .where(eq(filiais.id, amaz04!.id));
      await carregar();
      expect((await filialDe('AMAZ03'))!.cidade).toBe('Sorriso');
      expect((await filialDe('AMAZ04'))!.cidade).toBe('Cidade Corrigida');
    });
  });
});
