// Grava a carga do Prime (já anonimizada por prepararCargaPrime) num banco migrado, numa
// transação só. Upsert idempotente pela chave do Prime: rodar de novo com os mesmos arquivos
// atualiza em vez de duplicar. Registra a execução em `importacoes` e no `audit_log`.
//   empresa  ← empresas.codigo_prime
//   unidade  → filiais (empresa_id, unidade_prime)       subunidade → subunidades (prime:<emp>:<nome>)
//   veículo  → veiculos.chave_anonima, depois (empresa_id, codigo_prime)
//   condutor → condutores.chave_anonima, depois (empresa_id, codigo_prime)
//   posto    → postos.cnpj     preço → precos_postos (posto, produto, atualizado_em)
//   abastecimento → abastecimentos.transacao_prime_id = prime:<emp>:<codAbastecimento>
import { chaveTexto, departamentoDaSubunidade } from '@frota/integrations';
import type { DepartamentoCodigo, EmpresaCodigo } from '@frota/domain';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from './client';
import type {
  AbastecimentoCarga,
  CargaPrime,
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
  type ErroImportacao,
} from './schema';

export const ORIGEM_PRIME = 'prime_anonimizado' as const;
export const CIDADE_NAO_INFORMADA = 'Não informada';
export const SEM_UNIDADE = 'SEM UNIDADE (Prime)';
const LOTE = 500;
/** Erros guardados em importacoes.erros (o total vai em linhas_erro). */
const MAX_ERROS_GRAVADOS = 500;

const NOMES_EMPRESA: Record<EmpresaCodigo, string> = {
  amazonia: 'Amazônia Máquinas',
  araguaia: 'Araguaia',
  tratormaq: 'Tratormáq',
};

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

export interface ResumoCargaPrime {
  empresa: EmpresaCodigo;
  importacaoId: string;
  filiais: number;
  subunidades: number;
  veiculos: Contagem & { soNoHistorico: number; deOutraEmpresa: number };
  condutores: Contagem & { soNoHistorico: number; deOutraEmpresa: number };
  postos: number;
  precos: { novos: number; jaGravados: number };
  abastecimentos: Contagem & { semCondutor: number };
  linhasTotal: number;
  linhasErro: number;
  avisos: number;
}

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
    const g = new Gravador(tx, carga, o, empresa.id, importacaoId);

    await g.estrutura();
    await g.gravarVeiculos();
    await g.gravarCondutores();
    await g.gravarPostosEPrecos();
    await g.gravarAbastecimentos();

    const r = g.resumo;
    const linhasErro = carga.erros.length;
    const erros: ErroImportacao[] = carga.erros.slice(0, MAX_ERROS_GRAVADOS);
    await tx
      .update(importacoes)
      .set({
        situacao: 'importada',
        linhasTotal: carga.linhasTotal,
        linhasValidas: carga.linhasTotal - linhasErro,
        linhasErro,
        linhasDuplicadas: r.abastecimentos.atualizados,
        erros,
        atualizadoEm: o.agora,
      })
      .where(eq(importacoes.id, importacaoId));

    const resumo: ResumoCargaPrime = {
      ...r,
      empresa: empresa.codigo,
      importacaoId,
      linhasTotal: carga.linhasTotal,
      linhasErro,
      avisos: carga.avisos.length + g.avisos.length,
    };
    await tx.insert(auditLog).values({
      atorId: ator,
      acao: 'importacao.prime',
      entidade: 'importacao',
      entidadeId: importacaoId,
      origem: 'importacao',
      // só contagens: nenhum dado pessoal (nem fictício) vai para a trilha
      dados: {
        anonimizado: true,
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
      throw new Error(
        `O código Prime ${o.codigoEmpresa} já é da empresa "${porCodigo.codigo}", não de "${o.grupo}".`,
      );
    }
    return porCodigo;
  }
  if (!o.grupo) {
    throw new Error(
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
    throw new Error(`A empresa "${o.grupo}" já está ligada a outro código Prime.`);
  }
  await tx
    .update(empresas)
    .set({ codigoPrime: o.codigoEmpresa, atualizadoEm: o.agora })
    .where(eq(empresas.id, e!.id));
  return { id: e!.id, codigo: e!.codigo };
}

class Gravador {
  readonly avisos: string[] = [];
  readonly resumo = {
    filiais: 0,
    subunidades: 0,
    veiculos: { criados: 0, atualizados: 0, soNoHistorico: 0, deOutraEmpresa: 0 },
    condutores: { criados: 0, atualizados: 0, soNoHistorico: 0, deOutraEmpresa: 0 },
    postos: 0,
    precos: { novos: 0, jaGravados: 0 },
    abastecimentos: { criados: 0, atualizados: 0, semCondutor: 0 },
  };
  private readonly filialPorUnidade = new Map<string, string>();
  private readonly subPorNome = new Map<string, { id: string; filialId: string }>();
  private readonly deptoPorCodigo = new Map<DepartamentoCodigo, string>();
  private readonly veiculoPorChave = new Map<string, { id: string; filialId: string }>();
  private readonly condutorPorRegistro = new Map<number, string>();
  private readonly condutorPorChave = new Map<string, string | null>();
  private readonly postoPorCnpj = new Map<string, string>();
  private readonly prime = { origemDado: ORIGEM_PRIME, simulado: false } as const;

  constructor(
    private readonly tx: Tx,
    private readonly carga: CargaPrime,
    private readonly o: OpcoesGravacao,
    private readonly empresaId: string,
    private readonly importacaoId: string,
  ) {}

  // --- unidades e subunidades --------------------------------------------------------

  async estrutura() {
    const unidades = new Set<string>();
    const subs = new Map<string, string | null>();
    for (const x of [...this.carga.veiculos, ...this.carga.condutores]) {
      if (x.unidade) unidades.add(x.unidade);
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
    const nome = unidade ?? SEM_UNIDADE;
    const cache = this.filialPorUnidade.get(nome);
    if (cache) return cache;
    const [f] = await this.tx
      .insert(filiais)
      .values({
        empresaId: this.empresaId,
        nome,
        cidade: CIDADE_NAO_INFORMADA,
        unidadePrime: nome,
        ...this.prime,
        criadoEm: this.o.agora,
        atualizadoEm: this.o.agora,
      })
      .onConflictDoUpdate({
        target: [filiais.empresaId, filiais.unidadePrime],
        set: { atualizadoEm: this.o.agora },
      })
      .returning({ id: filiais.id, novo: sql<boolean>`(xmax = 0)` });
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

  private async acharVeiculo(chave: string, codigoPrime: number | null) {
    const [porChave] = await this.tx
      .select({ id: veiculos.id, empresaId: veiculos.empresaId, situacao: veiculos.situacao })
      .from(veiculos)
      .where(eq(veiculos.chaveAnonima, chave));
    if (porChave || codigoPrime === null) return porChave ?? null;
    const [porCodigo] = await this.tx
      .select({ id: veiculos.id, empresaId: veiculos.empresaId, situacao: veiculos.situacao })
      .from(veiculos)
      .where(and(eq(veiculos.empresaId, this.empresaId), eq(veiculos.codigoPrime, codigoPrime)));
    return porCodigo ?? null;
  }

  async gravarVeiculos() {
    for (const v of this.carga.veiculos) await this.gravarVeiculo(v);
  }

  private async gravarVeiculo(v: VeiculoCarga) {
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
      ...(v.kmAtual !== null && { kmAtual: v.kmAtual }),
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
    const existente = await this.acharVeiculo(v.chave, v.codigoPrime);
    if (existente && existente.empresaId && existente.empresaId !== this.empresaId) {
      // mesmo veículo no Prime de outra empresa do grupo (ex.: EMPRESTADO): fica na original
      this.resumo.veiculos.deOutraEmpresa++;
      this.veiculoPorChave.set(v.chave, { id: existente.id, filialId });
      return;
    }
    if (existente) {
      const situacao = !v.ativo
        ? ('inativo' as const)
        : existente.situacao === 'inativo'
          ? ('ativo' as const)
          : existente.situacao;
      await this.tx
        .update(veiculos)
        .set({
          ...campos,
          situacao,
          empresaId: this.empresaId,
          codigoPrime: v.codigoPrime,
          chaveAnonima: v.chave,
        })
        .where(eq(veiculos.id, existente.id));
      this.resumo.veiculos.atualizados++;
      this.veiculoPorChave.set(v.chave, { id: existente.id, filialId });
      await this.contratoProprio(existente.id, v);
      return;
    }
    const placa = await this.placaLivre(v.placas);
    if (!placa) {
      this.avisos.push(`linha ${v.linha}: sem placa fictícia livre; veículo não gravado`);
      return;
    }
    const [novo] = await this.tx
      .insert(veiculos)
      .values({
        ...campos,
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
    this.veiculoPorChave.set(v.chave, { id: novo!.id, filialId });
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

  /** Veículo que só aparece no histórico de abastecimentos (saiu do cadastro do Prime). */
  private async veiculoDoHistorico(x: AbastecimentoCarga) {
    const cache = this.veiculoPorChave.get(x.chaveVeiculo);
    if (cache) return cache;
    const existente = await this.acharVeiculo(x.chaveVeiculo, null);
    if (existente) {
      const saida = { id: existente.id, filialId: '' };
      this.veiculoPorChave.set(x.chaveVeiculo, saida);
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
    const saida = { id: novo!.id, filialId };
    this.veiculoPorChave.set(x.chaveVeiculo, saida);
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

  private async acharCondutor(chave: string, registro: number | null) {
    const [porChave] = await this.tx
      .select({ id: condutores.id, empresaId: condutores.empresaId })
      .from(condutores)
      .where(eq(condutores.chaveAnonima, chave));
    if (porChave || registro === null) return porChave ?? null;
    const [porCodigo] = await this.tx
      .select({ id: condutores.id, empresaId: condutores.empresaId })
      .from(condutores)
      .where(and(eq(condutores.empresaId, this.empresaId), eq(condutores.codigoPrime, registro)));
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
    const existente = await this.acharCondutor(c.chave, c.codigoPrime);
    if (existente && existente.empresaId && existente.empresaId !== this.empresaId) {
      this.resumo.condutores.deOutraEmpresa++;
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
      this.resumo.condutores.atualizados++;
    } else {
      const cpf = await this.cpfLivre(c.cpfs);
      if (cpf === undefined) {
        this.avisos.push(`linha ${c.linha}: sem CPF fictício livre; condutor não gravado`);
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
    const linhas: Novo[] = [];
    for (const x of this.carga.abastecimentos) {
      const veiculo = await this.veiculoDoHistorico(x);
      if (!veiculo) {
        this.avisos.push(`${x.arquivo}: linha ${x.linha}: sem placa fictícia livre; não gravado`);
        continue;
      }
      const condutorId = await this.condutorDoAbastecimento(x, veiculo.filialId);
      if (!condutorId) this.resumo.abastecimentos.semCondutor++;
      linhas.push({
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
        transacaoPrimeId: `prime:${this.o.codigoEmpresa}:${x.codigoPrime}`,
        origem: 'prime',
        importacaoId: this.importacaoId,
        ...this.prime,
        criadoEm: this.o.agora,
        atualizadoEm: this.o.agora,
      });
    }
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
        })
        .returning({ novo: sql<boolean>`(xmax = 0)` });
      for (const x of r) {
        if (x.novo) this.resumo.abastecimentos.criados++;
        else this.resumo.abastecimentos.atualizados++;
      }
    }
  }
}
