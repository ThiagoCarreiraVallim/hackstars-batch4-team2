// Grava a carga do Prime (já pseudonimizada por prepararCargaPrime) num banco migrado, numa
// transação só. Upsert idempotente pela chave do Prime: rodar de novo com os mesmos arquivos
// atualiza em vez de duplicar. Registra a execução em `importacoes` e no `audit_log`.
//   empresa  ← empresas.codigo_prime
//   unidade  → filiais (empresa_id, unidade_prime)       subunidade → subunidades (prime:<emp>:<nome>)
//   veículo  → veiculos_chaves (placa nos 2 formatos), depois (empresa_id, codigo_prime) só entre
//              os já importados do Prime, depois chassi/RENAVAM
//   condutor → condutores.chave_anonima, depois (empresa_id, codigo_prime) só entre os do Prime
//   posto    → postos.cnpj     preço → precos_postos (posto, produto, atualizado_em)
//   abastecimento → abastecimentos.transacao_prime_id = prime:<emp>:<codAbastecimento>
// Registro que não veio do Prime (cadastro na tela, seed) nunca é sobrescrito. km só sobe.
import { chaveTexto, departamentoDaSubunidade } from '@frota/integrations';
import {
  cidadeDaUnidade,
  unidadeInexistente,
  type DepartamentoCodigo,
  type EmpresaCodigo,
} from '@frota/domain';
import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import type { Db } from './client';
import type {
  AbastecimentoCarga,
  CargaPrime,
  ChaveVeiculo,
  CondutorCarga,
  VeiculoCarga,
} from './importar-prime-carga';
import {
  abastecimentos,
  auditLog,
  condutores,
  contratos,
  departamentos,
  empresas,
  filiais,
  importacoes,
  postos,
  precosPostos,
  subunidades,
  telefonesPessoa,
  veiculos,
  veiculosChaves,
  type ErroImportacao,
} from './schema';

/** Valor do enum origem_dado (o nome ficou da 1ª versão: o dado é pseudonimizado). */
export const ORIGEM_PRIME = 'prime_anonimizado' as const;
export const CIDADE_NAO_INFORMADA = 'Não informada';
export const SEM_UNIDADE = 'SEM UNIDADE (Prime)';
export const AVISO_UNIDADE_INEXISTENTE = 'unidade inexistente segundo o cliente';
const LOTE = 500;
/** Erros e avisos guardados em importacoes (o total vai nas contagens). */
const MAX_GRAVADOS = 500;

const NOMES_EMPRESA: Record<EmpresaCodigo, string> = {
  amazonia: 'Amazônia Máquinas',
  araguaia: 'Araguaia',
  tratormaq: 'Tratormáq',
};

/** Erro de uso da carga, com mensagem nossa (sem valor do arquivo): o CLI pode imprimir. */
export class ErroCargaPrime extends Error {
  override readonly name = 'ErroCargaPrime';
}

export interface OpcoesGravacao {
  /** Código do cliente no Prime (o --empresa do CLI). */
  codigoEmpresa: number;
  /** Empresa do grupo; obrigatória na primeira carga desse código. */
  grupo?: EmpresaCodigo;
  arquivoNome: string;
  sha256: string;
  agora: Date;
  atorId?: string;
}

export interface Contagem {
  criados: number;
  atualizados: number;
}

type ContagemCadastro = Contagem & {
  soNoHistorico: number;
  deOutraEmpresa: number;
  /** Achados, mas cadastrados fora do Prime (tela, seed): não foram alterados. */
  preservados: number;
};

export interface ResumoCargaPrime {
  empresa: EmpresaCodigo;
  importacaoId: string;
  filiais: number;
  subunidades: number;
  veiculos: ContagemCadastro;
  condutores: ContagemCadastro;
  postos: number;
  precos: { novos: number; jaGravados: number };
  abastecimentos: Contagem & { semCondutor: number };
  linhasTotal: number;
  linhasErro: number;
  /** Linhas válidas que não foram gravadas (sem fictício livre, placa repetida). */
  linhasPuladas: number;
  /** Transações repetidas entre arquivos (fica a do mais novo). */
  duplicadas: number;
  /** Campos de texto descartados pela varredura de dado pessoal, por coluna. */
  limpos: Record<string, number>;
  avisos: number;
}

/** Cidade da filial vazia ou "Não informada" (o padrão da carga). */
const cidadeNaoInformada = sql`(trim(${filiais.cidade}) = '' or lower(trim(${filiais.cidade})) = lower(${CIDADE_NAO_INFORMADA}))`;

const lotes = <T>(xs: T[], n = LOTE) =>
  Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, (i + 1) * n));
const chaveSub = (codigoEmpresa: number, nome: string) =>
  `prime:${codigoEmpresa}:${chaveTexto(nome)}`;

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export async function gravarCargaPrime(
  db: Db,
  carga: CargaPrime,
  o: OpcoesGravacao,
): Promise<ResumoCargaPrime> {
  const ator = o.atorId ?? 'sistema';
  return db.transaction(async (tx) => {
    const empresa = await resolverEmpresa(tx, o);
    const [imp] = await tx
      .insert(importacoes)
      .values({
        fonte: 'prime',
        situacao: 'recebida',
        arquivoNome: o.arquivoNome,
        sha256: o.sha256,
        enviadoPor: ator,
        criadoEm: o.agora,
        atualizadoEm: o.agora,
      })
      .returning({ id: importacoes.id });
    const importacaoId = imp!.id;
    const g = new Gravador(tx, carga, o, empresa.id, importacaoId, ator);

    await g.estrutura();
    await g.gravarVeiculos();
    await g.gravarCondutores();
    await g.gravarPostosEPrecos();
    await g.gravarAbastecimentos();
    await g.gravarAuditorias();

    const r = g.resumo;
    const linhasErro = carga.erros.length;
    const avisos: ErroImportacao[] = [...carga.avisos, ...g.avisos];
    await tx
      .update(importacoes)
      .set({
        situacao: 'importada',
        linhasTotal: carga.linhasTotal,
        linhasValidas: Math.max(
          0,
          carga.linhasTotal - linhasErro - carga.duplicadas - g.linhasPuladas,
        ),
        linhasErro,
        linhasDuplicadas: carga.duplicadas + r.abastecimentos.atualizados,
        erros: carga.erros.slice(0, MAX_GRAVADOS),
        avisos: avisos.slice(0, MAX_GRAVADOS),
        atualizadoEm: o.agora,
      })
      .where(eq(importacoes.id, importacaoId));

    const resumo: ResumoCargaPrime = {
      ...r,
      empresa: empresa.codigo,
      importacaoId,
      linhasTotal: carga.linhasTotal,
      linhasErro,
      linhasPuladas: g.linhasPuladas,
      duplicadas: carga.duplicadas,
      limpos: carga.limpos,
      avisos: avisos.length,
    };
    await tx.insert(auditLog).values({
      atorId: ator,
      acao: 'importacao.prime',
      entidade: 'importacao',
      entidadeId: importacaoId,
      origem: 'importacao',
      // só contagens: nenhum dado pessoal (nem fictício) vai para a trilha
      dados: {
        pseudonimizado: true,
        codigoPrime: o.codigoEmpresa,
        arquivos: carga.arquivos,
        ...resumo,
      },
    });
    return resumo;
  });
}

async function resolverEmpresa(tx: Tx, o: OpcoesGravacao) {
  const [porCodigo] = await tx
    .select({ id: empresas.id, codigo: empresas.codigo })
    .from(empresas)
    .where(eq(empresas.codigoPrime, o.codigoEmpresa));
  if (porCodigo) {
    if (o.grupo && o.grupo !== porCodigo.codigo) {
      throw new ErroCargaPrime(
        `O código Prime ${o.codigoEmpresa} já é da empresa "${porCodigo.codigo}", não de "${o.grupo}".`,
      );
    }
    return porCodigo;
  }
  if (!o.grupo) {
    throw new ErroCargaPrime(
      `Código Prime ${o.codigoEmpresa} ainda sem empresa: rode com --grupo amazonia|araguaia|tratormaq.`,
    );
  }
  await tx
    .insert(empresas)
    .values({ codigo: o.grupo, nome: NOMES_EMPRESA[o.grupo] })
    .onConflictDoNothing();
  const [e] = await tx
    .select({ id: empresas.id, codigo: empresas.codigo, codigoPrime: empresas.codigoPrime })
    .from(empresas)
    .where(eq(empresas.codigo, o.grupo));
  if (e!.codigoPrime !== null && e!.codigoPrime !== o.codigoEmpresa) {
    throw new ErroCargaPrime(`A empresa "${o.grupo}" já está ligada a outro código Prime.`);
  }
  await tx
    .update(empresas)
    .set({ codigoPrime: o.codigoEmpresa, atualizadoEm: o.agora })
    .where(eq(empresas.id, e!.id));
  return { id: e!.id, codigo: e!.codigo };
}

/** Colunas lidas para decidir e auditar a atualização do veículo. */
const colunasVeiculo = {
  id: veiculos.id,
  empresaId: veiculos.empresaId,
  origemDado: veiculos.origemDado,
  situacao: veiculos.situacao,
  filialId: veiculos.filialId,
  centroCustoId: veiculos.centroCustoId,
  departamentoId: veiculos.departamentoId,
  codigoPrime: veiculos.codigoPrime,
  chaveAnonima: veiculos.chaveAnonima,
  vinculoPrime: veiculos.vinculoPrime,
  tipo: veiculos.tipo,
  combustivel: veiculos.combustivel,
  marca: veiculos.marca,
  modelo: veiculos.modelo,
  ano: veiculos.ano,
  chassi: veiculos.chassi,
  renavam: veiculos.renavam,
};
type VeiculoAtual = Pick<typeof veiculos.$inferSelect, keyof typeof colunasVeiculo>;

const colunasCondutor = {
  id: condutores.id,
  empresaId: condutores.empresaId,
  origemDado: condutores.origemDado,
  ativo: condutores.ativo,
  filialId: condutores.filialId,
  subunidadeId: condutores.subunidadeId,
  codigoPrime: condutores.codigoPrime,
  nome: condutores.nome,
  cnh: condutores.cnh,
  cnhValidade: condutores.cnhValidade,
  cnhCategoria: condutores.cnhCategoria,
  cargo: condutores.cargo,
  email: condutores.email,
};
type CondutorAtual = Pick<typeof condutores.$inferSelect, keyof typeof colunasCondutor>;

/**
 * Campos que mudaram, para o audit_log (só os que existem em `antes`). `comValor` = ids,
 * enums e booleanos (sem dado pessoal, nem fictício): saem com antes/depois; o resto sai só
 * com o nome do campo.
 */
export function mudancas(
  antes: Record<string, unknown>,
  depois: Record<string, unknown>,
  comValor: readonly string[],
) {
  const campos: string[] = [];
  const valores: Record<string, { antes: unknown; depois: unknown }> = {};
  for (const k of Object.keys(depois)) {
    if (!(k in antes)) continue;
    const a = antes[k] instanceof Date ? (antes[k] as Date).getTime() : antes[k];
    const d = depois[k] instanceof Date ? (depois[k] as Date).getTime() : depois[k];
    if (d === undefined || (a ?? null) === (d ?? null)) continue;
    campos.push(k);
    if (comValor.includes(k)) valores[k] = { antes: antes[k] ?? null, depois: depois[k] ?? null };
  }
  return { campos, valores };
}

const VEICULO_COM_VALOR = [
  'situacao',
  'filialId',
  'centroCustoId',
  'departamentoId',
  'empresaId',
  'vinculoPrime',
  'tipo',
  'combustivel',
  'ano',
] as const;
const CONDUTOR_COM_VALOR = ['ativo', 'filialId', 'subunidadeId', 'empresaId'] as const;

class Gravador {
  readonly avisos: ErroImportacao[] = [];
  linhasPuladas = 0;
  readonly resumo = {
    filiais: 0,
    subunidades: 0,
    veiculos: { criados: 0, atualizados: 0, soNoHistorico: 0, deOutraEmpresa: 0, preservados: 0 },
    condutores: {
      criados: 0,
      atualizados: 0,
      soNoHistorico: 0,
      deOutraEmpresa: 0,
      preservados: 0,
    },
    postos: 0,
    precos: { novos: 0, jaGravados: 0 },
    abastecimentos: { criados: 0, atualizados: 0, semCondutor: 0 },
  };
  private readonly filialPorUnidade = new Map<string, string>();
  private readonly unidadesInexistentes = new Set<string>();
  private readonly subPorNome = new Map<string, { id: string; filialId: string }>();
  private readonly deptoPorCodigo = new Map<DepartamentoCodigo, string>();
  /** Qualquer chave do veículo (placa, chassi, RENAVAM) → veículo já resolvido nesta carga. */
  private readonly veiculoPorChave = new Map<string, { id: string; filialId: string }>();
  /** Veículos do cadastro já gravados nesta carga (dois cadastros não viram um só). */
  private readonly veiculosDaCarga = new Set<string>();
  private readonly condutorPorRegistro = new Map<number, string>();
  private readonly condutorPorChave = new Map<string, string | null>();
  private readonly postoPorCnpj = new Map<string, string>();
  private readonly auditorias: (typeof auditLog.$inferInsert)[] = [];
  private readonly prime = { origemDado: ORIGEM_PRIME, simulado: false } as const;

  constructor(
    private readonly tx: Tx,
    private readonly carga: CargaPrime,
    private readonly o: OpcoesGravacao,
    private readonly empresaId: string,
    private readonly importacaoId: string,
    private readonly ator: string,
  ) {}

  private avisar(arquivo: string, linha: number, mensagem: string) {
    this.avisos.push({ linha, mensagem: `${arquivo}: ${mensagem}` });
  }

  private auditar(entidade: 'veiculo' | 'condutor', id: string, m: ReturnType<typeof mudancas>) {
    if (m.campos.length === 0) return;
    this.auditorias.push({
      atorId: this.ator,
      acao: `${entidade}.atualizado`,
      entidade,
      entidadeId: id,
      origem: 'importacao',
      dados: { importacaoId: this.importacaoId, campos: m.campos, mudancas: m.valores },
      ocorridoEm: this.o.agora,
    });
  }

  async gravarAuditorias() {
    for (const lote of lotes(this.auditorias)) await this.tx.insert(auditLog).values(lote);
  }

  // --- unidades e subunidades --------------------------------------------------------

  async estrutura() {
    const unidades = new Set<string>();
    const subs = new Map<string, string | null>();
    const cadastros = [
      ...this.carga.veiculos.map((x) => ({ ...x, arquivo: 'cadastro de veículos' })),
      ...this.carga.condutores.map((x) => ({ ...x, arquivo: 'cadastro de condutores' })),
    ];
    for (const x of cadastros) {
      if (x.unidade && unidadeInexistente(x.unidade)) {
        // AMAZ07–11: a filial não é criada; a linha fica na SEM UNIDADE (cidade não informada)
        if (!this.unidadesInexistentes.has(x.unidade)) {
          this.unidadesInexistentes.add(x.unidade);
          this.avisar(x.arquivo, x.linha, `${AVISO_UNIDADE_INEXISTENTE} (${x.unidade})`);
        }
      } else if (x.unidade) unidades.add(x.unidade);
      if (x.subunidade && !subs.get(x.subunidade)) subs.set(x.subunidade, x.unidade);
    }
    for (const x of this.carga.abastecimentos) {
      for (const cc of [x.veiculo.centroCusto, x.condutor.centroCusto]) {
        if (cc && !subs.has(cc)) subs.set(cc, null);
      }
    }
    for (const u of unidades) await this.filial(u);
    for (const [nome, unidade] of subs) await this.subunidade(nome, unidade);
  }

  private async filial(unidade: string | null): Promise<string> {
    if (unidade && unidadeInexistente(unidade)) return this.filial(null);
    const nome = unidade ?? SEM_UNIDADE;
    const cache = this.filialPorUnidade.get(nome);
    if (cache) return cache;
    const local = unidade ? cidadeDaUnidade(unidade) : null;
    const [f] = await this.tx
      .insert(filiais)
      .values({
        empresaId: this.empresaId,
        nome,
        cidade: local?.cidade ?? CIDADE_NAO_INFORMADA,
        uf: local?.uf ?? 'MT',
        unidadePrime: nome,
        ...this.prime,
        criadoEm: this.o.agora,
        atualizadoEm: this.o.agora,
      })
      .onConflictDoUpdate({
        target: [filiais.empresaId, filiais.unidadePrime],
        // a cidade só entra onde ainda não foi informada: correção feita à mão fica
        set: local
          ? {
              cidade: sql`case when ${cidadeNaoInformada} then excluded.cidade else ${filiais.cidade} end`,
              uf: sql`case when ${cidadeNaoInformada} then excluded.uf else ${filiais.uf} end`,
              atualizadoEm: this.o.agora,
            }
          : { atualizadoEm: this.o.agora },
      })
      .returning({ id: filiais.id, novo: sql<boolean>`(xmax = 0)`, simulado: filiais.simulado });
    if (f!.simulado) {
      // o seed simulado roda no mesmo banco: dado real nunca entra numa filial simulada
      throw new ErroCargaPrime(
        'Uma unidade do Prime tem o mesmo nome de uma filial simulada do seed nesta empresa; ' +
          'nada foi gravado. Renomeie a unidade_prime da filial simulada e rode de novo.',
      );
    }
    if (f!.novo) this.resumo.filiais++;
    this.filialPorUnidade.set(nome, f!.id);
    return f!.id;
  }

  private async subunidade(nome: string, unidade: string | null) {
    const cache = this.subPorNome.get(nome);
    if (cache) return cache;
    const filialId = await this.filial(unidade);
    const [s] = await this.tx
      .insert(subunidades)
      .values({
        tipo: 'centro_custo',
        codigo: chaveSub(this.o.codigoEmpresa, nome),
        nome,
        filialId,
        ...this.prime,
        criadoEm: this.o.agora,
        atualizadoEm: this.o.agora,
      })
      .onConflictDoUpdate({
        target: [subunidades.tipo, subunidades.codigo],
        // a unidade "de verdade" vence a provisória (SEM UNIDADE) vinda só do abastecimento
        set: unidade
          ? { nome, filialId, atualizadoEm: this.o.agora }
          : { atualizadoEm: this.o.agora },
      })
      .returning({
        id: subunidades.id,
        filialId: subunidades.filialId,
        novo: sql<boolean>`(xmax = 0)`,
      });
    if (s!.novo) this.resumo.subunidades++;
    const saida = { id: s!.id, filialId: s!.filialId ?? filialId };
    this.subPorNome.set(nome, saida);
    return saida;
  }

  private async departamento(subunidade: string | null): Promise<string | null> {
    const codigo = departamentoDaSubunidade(subunidade);
    if (!codigo) return null;
    const cache = this.deptoPorCodigo.get(codigo);
    if (cache) return cache;
    const nome = codigo.charAt(0).toUpperCase() + codigo.slice(1);
    await this.tx.insert(departamentos).values({ codigo, nome }).onConflictDoNothing();
    const [d] = await this.tx
      .select({ id: departamentos.id })
      .from(departamentos)
      .where(eq(departamentos.codigo, codigo));
    this.deptoPorCodigo.set(codigo, d!.id);
    return d!.id;
  }

  // --- veículos --------------------------------------------------------------------

  private async placaLivre(placas: string[]): Promise<string | null> {
    const usadas = await this.tx
      .select({ placa: veiculos.placa })
      .from(veiculos)
      .where(inArray(veiculos.placa, placas));
    const set = new Set(usadas.map((u) => u.placa));
    return placas.find((p) => !set.has(p)) ?? null;
  }

  /** Veículos donos das chaves, na ordem das chaves. */
  private async porChaves(chaves: ChaveVeiculo[]): Promise<VeiculoAtual[]> {
    if (chaves.length === 0) return [];
    const linhas = await this.tx
      .select({ ...colunasVeiculo, chave: veiculosChaves.chave })
      .from(veiculosChaves)
      .innerJoin(veiculos, eq(veiculos.id, veiculosChaves.veiculoId))
      .where(
        inArray(
          veiculosChaves.chave,
          chaves.map((c) => c.chave),
        ),
      );
    const porChave = new Map(linhas.map((l) => [l.chave, l]));
    return chaves.flatMap((c) => {
      const l = porChave.get(c.chave);
      return l ? [l] : [];
    });
  }

  /**
   * Acha o veículo: 1) por uma chave de placa (inclui a forma antiga/Mercosul); 2) pelo
   * codigo_prime, só entre os importados do Prime desta empresa (o seed e o cadastro na tela
   * nunca casam por código); 3) por chassi ou RENAVAM. `ignorar` = já usados nesta carga.
   */
  private async acharVeiculo(
    chaves: ChaveVeiculo[],
    codigoPrime: number | null,
    ignorar?: Set<string>,
  ): Promise<{ veiculo: VeiculoAtual | null; placaDeOutro: boolean }> {
    const livre = (v: VeiculoAtual) => !ignorar?.has(v.id);
    const porPlaca = await this.porChaves(chaves.filter((c) => c.tipo === 'placa'));
    const placa = porPlaca.find(livre);
    if (placa) return { veiculo: placa, placaDeOutro: false };
    if (porPlaca.length > 0) return { veiculo: null, placaDeOutro: true };
    if (codigoPrime !== null) {
      const [porCodigo] = await this.tx
        .select(colunasVeiculo)
        .from(veiculos)
        .where(
          and(
            eq(veiculos.empresaId, this.empresaId),
            eq(veiculos.codigoPrime, codigoPrime),
            eq(veiculos.origemDado, ORIGEM_PRIME),
          ),
        );
      if (porCodigo && livre(porCodigo)) return { veiculo: porCodigo, placaDeOutro: false };
    }
    const outro = (await this.porChaves(chaves.filter((c) => c.tipo !== 'placa'))).find(livre);
    return { veiculo: outro ?? null, placaDeOutro: false };
  }

  /** Guarda as chaves (a 1ª dona fica com a chave; nunca se perde uma chave antiga). */
  private async registrarChaves(veiculoId: string, chaves: ChaveVeiculo[]) {
    if (chaves.length > 0) {
      await this.tx
        .insert(veiculosChaves)
        .values(chaves.map((c) => ({ ...c, veiculoId, criadoEm: this.o.agora })))
        .onConflictDoNothing();
    }
  }

  private lembrar(chaves: ChaveVeiculo[], saida: { id: string; filialId: string }) {
    for (const c of chaves)
      if (!this.veiculoPorChave.has(c.chave)) this.veiculoPorChave.set(c.chave, saida);
  }

  /** codigo_prime só muda se nenhum outro veículo da empresa já usa (índice único). */
  private async codigoLivre(codigo: number, id: string) {
    const [outro] = await this.tx
      .select({ id: veiculos.id })
      .from(veiculos)
      .where(
        and(
          eq(veiculos.empresaId, this.empresaId),
          eq(veiculos.codigoPrime, codigo),
          ne(veiculos.id, id),
        ),
      );
    return !outro;
  }

  async gravarVeiculos() {
    for (const v of this.carga.veiculos) await this.gravarVeiculo(v);
  }

  private async gravarVeiculo(v: VeiculoCarga) {
    const arquivo = 'cadastro de veículos';
    const sub = v.subunidade ? await this.subunidade(v.subunidade, v.unidade) : null;
    const filialId = v.unidade
      ? await this.filial(v.unidade)
      : (sub?.filialId ?? (await this.filial(null)));
    const campos = {
      marca: v.marca ?? 'Não informada',
      modelo: v.modelo ?? 'Não informado',
      ano: v.ano,
      filialId,
      centroCustoId: sub?.id ?? null,
      departamentoId: await this.departamento(v.subunidade),
      tipo: v.tipo,
      tipoPrime: v.tipoPrime,
      combustivel: v.combustivel,
      capacidadeTanqueL: v.capacidadeTanqueL,
      chassi: v.chassi,
      renavam: v.renavam,
      cartaoFinal: v.cartaoFinal,
      prefixo: v.prefixo,
      vinculoPrime: v.vinculo,
      saldoContratado: v.saldoContratado,
      saldoRestante: v.saldoRestante,
      dadosPrime: v.dadosPrime,
      primeAtualizadoEm: this.o.agora,
      atualizadoEm: this.o.agora,
      ...this.prime,
    };
    const { veiculo: existente, placaDeOutro } = await this.acharVeiculo(
      v.chaves,
      v.codigoPrime,
      this.veiculosDaCarga,
    );
    if (placaDeOutro) {
      this.avisar(
        arquivo,
        v.linha,
        'placa equivalente à de outro veículo desta carga; não gravado',
      );
      this.linhasPuladas++;
      return;
    }
    if (existente && existente.empresaId && existente.empresaId !== this.empresaId) {
      // mesmo veículo no Prime de outra empresa do grupo (ex.: EMPRESTADO): fica na original
      this.resumo.veiculos.deOutraEmpresa++;
      this.lembrar(v.chaves, { id: existente.id, filialId });
      await this.registrarChaves(existente.id, v.chaves);
      return;
    }
    if (existente && existente.origemDado !== ORIGEM_PRIME) {
      // cadastro feito fora do Prime (tela, seed): as transações se ligam, nada é alterado
      this.resumo.veiculos.preservados++;
      this.lembrar(v.chaves, { id: existente.id, filialId: existente.filialId });
      return;
    }
    if (existente) {
      const situacao = !v.ativo
        ? ('inativo' as const)
        : existente.situacao === 'inativo'
          ? ('ativo' as const)
          : existente.situacao;
      const codigoPrime =
        existente.codigoPrime === v.codigoPrime ||
        (await this.codigoLivre(v.codigoPrime, existente.id))
          ? v.codigoPrime
          : existente.codigoPrime;
      const novos = {
        ...campos,
        situacao,
        empresaId: this.empresaId,
        codigoPrime,
        chaveAnonima: v.chave,
      };
      await this.tx
        .update(veiculos)
        .set({
          ...novos,
          // km só sobe: um km lançado depois no app não volta para o do Prime
          ...(v.kmAtual !== null && {
            kmAtual: sql`greatest(${veiculos.kmAtual}, ${v.kmAtual})`,
          }),
        })
        .where(eq(veiculos.id, existente.id));
      const m = mudancas(existente, novos, VEICULO_COM_VALOR);
      // placa trocada no Prime: registra o fato, sem chave nem placa
      m.campos = m.campos.map((c) => (c === 'chaveAnonima' ? 'placaNoPrime' : c));
      this.auditar('veiculo', existente.id, m);
      this.resumo.veiculos.atualizados++;
      this.veiculosDaCarga.add(existente.id);
      await this.registrarChaves(existente.id, v.chaves);
      this.lembrar(v.chaves, { id: existente.id, filialId });
      await this.contratoProprio(existente.id, v);
      return;
    }
    const placa = await this.placaLivre(v.placas);
    if (!placa) {
      this.avisar(arquivo, v.linha, 'sem placa fictícia livre; veículo não gravado');
      this.linhasPuladas++;
      return;
    }
    const [novo] = await this.tx
      .insert(veiculos)
      .values({
        ...campos,
        ...(v.kmAtual !== null && { kmAtual: v.kmAtual }),
        placa,
        empresaId: this.empresaId,
        codigoPrime: v.codigoPrime,
        chaveAnonima: v.chave,
        situacao: v.ativo ? 'ativo' : 'inativo',
        uso: 'coletivo',
        criadoEm: this.o.agora,
      })
      .returning({ id: veiculos.id });
    this.resumo.veiculos.criados++;
    this.veiculosDaCarga.add(novo!.id);
    await this.registrarChaves(novo!.id, v.chaves);
    this.lembrar(v.chaves, { id: novo!.id, filialId });
    await this.contratoProprio(novo!.id, v);
  }

  /** PROPRIO no Prime vira contrato próprio se o veículo ainda não tem contrato. */
  private async contratoProprio(veiculoId: string, v: VeiculoCarga) {
    if (v.vinculo !== 'proprio') return;
    const [tem] = await this.tx
      .select({ id: contratos.id })
      .from(contratos)
      .where(eq(contratos.veiculoId, veiculoId))
      .limit(1);
    if (tem) return;
    await this.tx
      .insert(contratos)
      .values({ veiculoId, tipo: 'proprio', inicio: v.cadastradoEm ?? this.o.agora });
  }

  /** Veículo do abastecimento; se só aparece no histórico (saiu do cadastro), cria inativo. */
  private async veiculoDoHistorico(x: AbastecimentoCarga) {
    for (const c of x.chavesVeiculo) {
      const cache = this.veiculoPorChave.get(c.chave);
      if (cache) return cache;
    }
    const { veiculo: existente } = await this.acharVeiculo(x.chavesVeiculo, null);
    if (existente) {
      const saida = { id: existente.id, filialId: existente.filialId };
      // a placa antiga (ou nova) passa a apontar para o veículo achado pelo chassi/RENAVAM
      if (existente.origemDado === ORIGEM_PRIME) {
        await this.registrarChaves(existente.id, x.chavesVeiculo);
      }
      this.lembrar(x.chavesVeiculo, saida);
      return saida;
    }
    const sub = x.veiculo.centroCusto ? this.subPorNome.get(x.veiculo.centroCusto) : undefined;
    const filialId = sub?.filialId ?? (await this.filial(null));
    const placa = await this.placaLivre(x.placas);
    if (!placa) return null;
    const [novo] = await this.tx
      .insert(veiculos)
      .values({
        placa,
        marca: x.veiculo.marca ?? 'Não informada',
        modelo: x.veiculo.modelo ?? 'Não informado',
        ano: x.veiculo.ano,
        empresaId: this.empresaId,
        filialId,
        centroCustoId: sub?.id ?? null,
        situacao: 'inativo',
        uso: 'coletivo',
        combustivel: x.combustivel,
        capacidadeTanqueL: x.veiculo.capacidadeTanqueL,
        chassi: x.veiculo.chassi,
        renavam: x.veiculo.renavam,
        prefixo: x.veiculo.prefixo,
        chaveAnonima: x.chaveVeiculo,
        primeAtualizadoEm: this.o.agora,
        ...this.prime,
        criadoEm: this.o.agora,
        atualizadoEm: this.o.agora,
      })
      .returning({ id: veiculos.id });
    this.resumo.veiculos.soNoHistorico++;
    await this.registrarChaves(novo!.id, x.chavesVeiculo);
    const saida = { id: novo!.id, filialId };
    this.lembrar(x.chavesVeiculo, saida);
    return saida;
  }

  // --- condutores ------------------------------------------------------------------

  private async cpfLivre(cpfs: string[]): Promise<string | null | undefined> {
    if (cpfs.length === 0) return null;
    const usados = await this.tx
      .select({ cpf: condutores.cpf })
      .from(condutores)
      .where(inArray(condutores.cpf, cpfs));
    const set = new Set(usados.map((u) => u.cpf));
    return cpfs.find((c) => !set.has(c));
  }

  /** Telefone fictício livre (o trigger de telefones_pessoa recusa número de outra pessoa). */
  private async telefoneLivre(telefone: string | null, condutorId: string | null) {
    if (!telefone) return null;
    const [dono] = await this.tx
      .select({ condutorId: telefonesPessoa.condutorId })
      .from(telefonesPessoa)
      .where(eq(telefonesPessoa.telefone, `+${telefone}`));
    const [outro] = await this.tx
      .select({ id: condutores.id })
      .from(condutores)
      .where(eq(condutores.telefone, telefone));
    const livre = (!dono || dono.condutorId === condutorId) && (!outro || outro.id === condutorId);
    return livre ? telefone : null;
  }

  /** Pela chave (HMAC); senão pelo registro, só entre os importados do Prime desta empresa. */
  private async acharCondutor(chave: string, registro: number | null) {
    const [porChave] = await this.tx
      .select(colunasCondutor)
      .from(condutores)
      .where(eq(condutores.chaveAnonima, chave));
    if (porChave || registro === null) return porChave ?? null;
    const [porCodigo] = await this.tx
      .select(colunasCondutor)
      .from(condutores)
      .where(
        and(
          eq(condutores.empresaId, this.empresaId),
          eq(condutores.codigoPrime, registro),
          eq(condutores.origemDado, ORIGEM_PRIME),
        ),
      );
    return porCodigo ?? null;
  }

  async gravarCondutores() {
    for (const c of this.carga.condutores) await this.gravarCondutor(c);
  }

  private async gravarCondutor(c: CondutorCarga) {
    const sub = c.subunidade ? await this.subunidade(c.subunidade, c.unidade) : null;
    const filialId = c.unidade
      ? await this.filial(c.unidade)
      : (sub?.filialId ?? (await this.filial(null)));
    const existente: CondutorAtual | null = await this.acharCondutor(c.chave, c.codigoPrime);
    if (existente && existente.empresaId && existente.empresaId !== this.empresaId) {
      this.resumo.condutores.deOutraEmpresa++;
      this.condutorPorRegistro.set(c.codigoPrime, existente.id);
      this.condutorPorChave.set(c.chave, existente.id);
      return;
    }
    if (existente && existente.origemDado !== ORIGEM_PRIME) {
      this.resumo.condutores.preservados++;
      this.condutorPorRegistro.set(c.codigoPrime, existente.id);
      this.condutorPorChave.set(c.chave, existente.id);
      return;
    }
    const campos = {
      nome: c.nome,
      cnh: c.cnh,
      cnhValidade: c.cnhValidade,
      cnhCategoria: c.cnhCategoria,
      filialId,
      subunidadeId: sub?.id ?? null,
      empresaId: this.empresaId,
      codigoPrime: c.codigoPrime,
      chaveAnonima: c.chave,
      cargo: c.cargo,
      email: c.email,
      ativo: c.ativo,
      ...this.prime,
      atualizadoEm: this.o.agora,
    };
    let id: string;
    if (existente) {
      const telefone = await this.telefoneLivre(c.telefone, existente.id);
      await this.tx
        .update(condutores)
        .set({ ...campos, ...(telefone && { telefone }) })
        .where(eq(condutores.id, existente.id));
      id = existente.id;
      this.auditar('condutor', id, mudancas(existente, campos, CONDUTOR_COM_VALOR));
      this.resumo.condutores.atualizados++;
    } else {
      const cpf = await this.cpfLivre(c.cpfs);
      if (cpf === undefined) {
        this.avisar(
          'cadastro de condutores',
          c.linha,
          'sem CPF fictício livre; condutor não gravado',
        );
        this.linhasPuladas++;
        return;
      }
      const [novo] = await this.tx
        .insert(condutores)
        .values({
          ...campos,
          cpf,
          telefone: await this.telefoneLivre(c.telefone, null),
          criadoEm: this.o.agora,
        })
        .returning({ id: condutores.id });
      id = novo!.id;
      this.resumo.condutores.criados++;
    }
    this.condutorPorRegistro.set(c.codigoPrime, id);
    this.condutorPorChave.set(c.chave, id);
  }

  /** Condutor do abastecimento: pelo registro desta carga, pela chave ou (último caso) novo. */
  private async condutorDoAbastecimento(x: AbastecimentoCarga, filialId: string) {
    const reg = x.condutor.registro;
    if (reg !== null && this.condutorPorRegistro.has(reg))
      return this.condutorPorRegistro.get(reg)!;
    if (!x.chaveCondutor) return null;
    if (this.condutorPorChave.has(x.chaveCondutor))
      return this.condutorPorChave.get(x.chaveCondutor)!;
    const existente = await this.acharCondutor(x.chaveCondutor, reg);
    let id: string | null = existente?.id ?? null;
    if (!existente && x.condutor.nome && x.condutor.cnh) {
      const cpf = await this.cpfLivre(x.cpfsCondutor);
      if (cpf !== undefined) {
        const sub = x.condutor.centroCusto
          ? this.subPorNome.get(x.condutor.centroCusto)
          : undefined;
        const [novo] = await this.tx
          .insert(condutores)
          .values({
            nome: x.condutor.nome,
            cpf,
            cnh: x.condutor.cnh,
            filialId: sub?.filialId ?? (filialId || (await this.filial(null))),
            subunidadeId: sub?.id ?? null,
            empresaId: this.empresaId,
            codigoPrime: reg,
            chaveAnonima: x.chaveCondutor,
            ativo: false,
            ...this.prime,
            criadoEm: this.o.agora,
            atualizadoEm: this.o.agora,
          })
          .returning({ id: condutores.id });
        id = novo!.id;
        this.resumo.condutores.soNoHistorico++;
      }
    }
    this.condutorPorChave.set(x.chaveCondutor, id);
    if (reg !== null && id) this.condutorPorRegistro.set(reg, id);
    return id;
  }

  // --- postos e preços -------------------------------------------------------------

  async gravarPostosEPrecos() {
    type NovoPosto = typeof postos.$inferInsert;
    const porCnpj = new Map<string, NovoPosto>();
    const juntar = (p: NovoPosto) => {
      const atual = porCnpj.get(p.cnpj);
      if (!atual) return porCnpj.set(p.cnpj, p);
      for (const [k, v] of Object.entries(p) as [keyof NovoPosto, unknown][]) {
        if (v !== null && v !== undefined && (atual[k] === null || atual[k] === undefined)) {
          (atual as Record<string, unknown>)[k] = v;
        }
      }
    };
    const base = { ...this.prime, criadoEm: this.o.agora, atualizadoEm: this.o.agora };
    for (const x of this.carga.abastecimentos) {
      if (x.posto) juntar({ ...x.posto, ...base });
    }
    for (const p of this.carga.precos) {
      for (const l of p.linhas) {
        juntar({
          cnpj: l.posto.cnpj,
          nome: l.posto.nome,
          endereco: l.posto.endereco,
          cidade: l.posto.cidade,
          telefone: l.posto.telefone,
          situacaoRede: l.posto.situacao,
          horarioFuncionamento: l.posto.horario,
          ...base,
        });
      }
    }
    const coalesce = (coluna: string) =>
      sql.raw(`coalesce(excluded."${coluna}", "postos"."${coluna}")`);
    for (const lote of lotes([...porCnpj.values()])) {
      const gravados = await this.tx
        .insert(postos)
        .values(lote)
        .onConflictDoUpdate({
          target: postos.cnpj,
          set: {
            nome: sql.raw('excluded."nome"'),
            razaoSocial: coalesce('razao_social'),
            endereco: coalesce('endereco'),
            bairro: coalesce('bairro'),
            cidade: coalesce('cidade'),
            uf: coalesce('uf'),
            telefone: coalesce('telefone'),
            latitude: coalesce('latitude'),
            longitude: coalesce('longitude'),
            horarioFuncionamento: coalesce('horario_funcionamento'),
            situacaoRede: coalesce('situacao_rede'),
            atualizadoEm: this.o.agora,
          },
        })
        .returning({ id: postos.id, cnpj: postos.cnpj });
      for (const p of gravados) this.postoPorCnpj.set(p.cnpj, p.id);
      this.resumo.postos += gravados.length;
    }

    const precos = this.carga.precos.flatMap((p) =>
      p.linhas.flatMap((l) =>
        l.precos.map((x) => ({
          postoId: this.postoPorCnpj.get(l.posto.cnpj)!,
          produto: x.produto,
          preco: x.preco,
          atualizadoEm: l.atualizadoEm,
          coletadoEm: p.coletadoEm,
          importacaoId: this.importacaoId,
          ...this.prime,
          criadoEm: this.o.agora,
        })),
      ),
    );
    for (const lote of lotes(precos)) {
      const novos = await this.tx
        .insert(precosPostos)
        .values(lote)
        .onConflictDoNothing()
        .returning({ id: precosPostos.id });
      this.resumo.precos.novos += novos.length;
      this.resumo.precos.jaGravados += lote.length - novos.length;
    }
  }

  // --- abastecimentos --------------------------------------------------------------

  async gravarAbastecimentos() {
    type Novo = typeof abastecimentos.$inferInsert;
    // uma linha por transação: o upsert em lote não aceita a mesma chave duas vezes
    const porTransacao = new Map<string, Novo>();
    for (const x of this.carga.abastecimentos) {
      const veiculo = await this.veiculoDoHistorico(x);
      if (!veiculo) {
        this.avisar(x.arquivo, x.linha, 'sem placa fictícia livre; não gravado');
        this.linhasPuladas++;
        continue;
      }
      const condutorId = await this.condutorDoAbastecimento(x, veiculo.filialId);
      if (!condutorId) this.resumo.abastecimentos.semCondutor++;
      const transacaoPrimeId = `prime:${this.o.codigoEmpresa}:${x.codigoPrime}`;
      porTransacao.delete(transacaoPrimeId);
      porTransacao.set(transacaoPrimeId, {
        veiculoId: veiculo.id,
        condutorId,
        ocorridoEm: x.ocorridoEm,
        posto: x.postoNome,
        postoId: x.posto ? (this.postoPorCnpj.get(x.posto.cnpj) ?? null) : null,
        cidade: x.cidade,
        litros: x.litros,
        valor: x.valor,
        precoLitro: x.precoLitro,
        km: x.km,
        kmAnterior: x.kmAnterior,
        combustivel: x.combustivel,
        produtoPrime: x.produto,
        status: x.status,
        motivoRecusa: x.status === 'recusado' ? (x.bloqueio?.rotulo ?? null) : null,
        codigoBloqueio: x.bloqueio?.codigo ?? null,
        mensagemPrime: x.parametroBloqueio,
        tipoVendaPrime: x.tipoVenda,
        kmPorLitroPrime: x.kmPorLitro,
        emissaoCo2Kg: x.emissaoCo2Kg,
        cartaoFinal: x.cartaoFinal,
        transacaoPrimeId,
        origem: 'prime',
        importacaoId: this.importacaoId,
        ...this.prime,
        criadoEm: this.o.agora,
        atualizadoEm: this.o.agora,
      });
    }
    const linhas = [...porTransacao.values()];
    const excluido = (c: string) => sql.raw(`excluded."${c}"`);
    const colunas = [
      'veiculo_id',
      'condutor_id',
      'ocorrido_em',
      'posto',
      'posto_id',
      'cidade',
      'litros',
      'valor',
      'preco_litro',
      'km',
      'km_anterior',
      'combustivel',
      'produto_prime',
      'status',
      'motivo_recusa',
      'codigo_bloqueio',
      'mensagem_prime',
      'tipo_venda_prime',
      'km_por_litro_prime',
      'emissao_co2_kg',
      'cartao_final',
      'importacao_id',
    ] as const;
    const camel = (s: string) => s.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
    const set = Object.fromEntries(colunas.map((c) => [camel(c), excluido(c)]));
    for (const lote of lotes(linhas)) {
      const r = await this.tx
        .insert(abastecimentos)
        .values(lote)
        .onConflictDoUpdate({
          target: abastecimentos.transacaoPrimeId,
          set: { ...set, atualizadoEm: this.o.agora },
          // transação lançada fora do Prime com o mesmo id nunca é sobrescrita
          setWhere: sql`${abastecimentos.origemDado} = ${ORIGEM_PRIME}`,
        })
        .returning({ novo: sql<boolean>`(xmax = 0)` });
      for (const x of r) {
        if (x.novo) this.resumo.abastecimentos.criados++;
        else this.resumo.abastecimentos.atualizados++;
      }
    }
  }
}
