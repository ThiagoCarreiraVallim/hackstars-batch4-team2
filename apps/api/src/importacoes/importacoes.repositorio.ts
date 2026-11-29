import {
  condutores,
  contratos,
  departamentos,
  empresas,
  filiais,
  importacoes,
  orcamentos,
  subunidades,
  veiculos,
  type Db,
  type ErroImportacao,
} from '@frota/db';
import type { LinhaCustoOperacional, LinhaRelacaoVeiculo } from '@frota/integrations';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { DB } from '../core/tokens';
import type {
  FiltrosImportacoes,
  ImportacaoResposta,
  ResultadoAplicacao,
} from './importacoes.schema';

export interface NovaImportacao {
  fonte: ImportacaoResposta['fonte'];
  situacao: ImportacaoResposta['situacao'];
  arquivoNome: string;
  sha256: string;
  competencia: Date | null;
  linhasTotal: number;
  linhasValidas: number;
  linhasErro: number;
  erros: ErroImportacao[];
  enviadoPor: string;
}

export abstract class ImportacoesRepositorio {
  abstract listar(filtros: FiltrosImportacoes): Promise<ImportacaoResposta[]>;
  abstract porId(id: string): Promise<ImportacaoResposta | null>;
  abstract jaImportado(sha256: string): Promise<ImportacaoResposta | null>;
  abstract registrar(dados: NovaImportacao, agora: Date): Promise<ImportacaoResposta>;
  abstract filialExiste(id: string): Promise<boolean>;
  /** true = o banco já tem frota ou pessoas carregadas pelo importar:prime (pseudonimizadas). */
  abstract temDadosPrime(): Promise<boolean>;
  abstract aplicarRelacaoVeiculos(
    linhas: LinhaRelacaoVeiculo[],
    importacaoId: string,
    agora: Date,
  ): Promise<ResultadoAplicacao>;
  abstract aplicarOrcamento(
    linhas: LinhaCustoOperacional[],
    filialId: string,
    importacaoId: string,
    atorId: string,
    agora: Date,
  ): Promise<ResultadoAplicacao>;
}

const NOMES_EMPRESA = {
  amazonia: 'Amazônia Máquinas',
  araguaia: 'Araguaia',
  tratormaq: 'Tratormáq',
};
const finalCnh = (cnh: string) => cnh.slice(-4);

@Injectable()
export class ImportacoesRepositorioDrizzle extends ImportacoesRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  private colunas() {
    return {
      id: importacoes.id,
      fonte: importacoes.fonte,
      situacao: importacoes.situacao,
      arquivoNome: importacoes.arquivoNome,
      sha256: importacoes.sha256,
      competencia: importacoes.competencia,
      linhasTotal: importacoes.linhasTotal,
      linhasValidas: importacoes.linhasValidas,
      linhasErro: importacoes.linhasErro,
      linhasDuplicadas: importacoes.linhasDuplicadas,
      erros: importacoes.erros,
      enviadoPor: importacoes.enviadoPor,
      criadoEm: importacoes.criadoEm,
    };
  }

  listar(f: FiltrosImportacoes) {
    return this.db
      .select(this.colunas())
      .from(importacoes)
      .where(f.fonte ? eq(importacoes.fonte, f.fonte) : undefined)
      .orderBy(desc(importacoes.criadoEm))
      .limit(f.limite)
      .offset(f.offset);
  }

  async porId(id: string) {
    const [i] = await this.db
      .select(this.colunas())
      .from(importacoes)
      .where(eq(importacoes.id, id));
    return i ?? null;
  }

  async jaImportado(sha256: string) {
    const [i] = await this.db
      .select(this.colunas())
      .from(importacoes)
      .where(and(eq(importacoes.sha256, sha256), eq(importacoes.situacao, 'importada')))
      .limit(1);
    return i ?? null;
  }

  async registrar(dados: NovaImportacao, agora: Date) {
    const [i] = await this.db
      .insert(importacoes)
      .values({ ...dados, criadoEm: agora, atualizadoEm: agora })
      .returning({ id: importacoes.id });
    return (await this.porId(i!.id))!;
  }

  async filialExiste(id: string) {
    const [f] = await this.db.select({ id: filiais.id }).from(filiais).where(eq(filiais.id, id));
    return !!f;
  }

  async temDadosPrime() {
    const prime = 'prime_anonimizado' as const;
    const [v] = await this.db
      .select({ id: veiculos.id })
      .from(veiculos)
      .where(eq(veiculos.origemDado, prime))
      .limit(1);
    if (v) return true;
    const [c] = await this.db
      .select({ id: condutores.id })
      .from(condutores)
      .where(eq(condutores.origemDado, prime))
      .limit(1);
    return !!c;
  }

  async aplicarRelacaoVeiculos(linhas: LinhaRelacaoVeiculo[], _importacaoId: string, agora: Date) {
    return this.db.transaction(async (tx) => {
      const r: ResultadoAplicacao = { criados: 0, atualizados: 0, avisos: [] };
      const cacheEmpresa = new Map<string, string>();
      const cacheFilial = new Map<string, string>();
      const cacheDepto = new Map<string, string>();

      const empresaId = async (codigo: LinhaRelacaoVeiculo['empresa']) => {
        if (cacheEmpresa.has(codigo)) return cacheEmpresa.get(codigo)!;
        await tx
          .insert(empresas)
          .values({ codigo, nome: NOMES_EMPRESA[codigo] })
          .onConflictDoNothing();
        const [e] = await tx
          .select({ id: empresas.id })
          .from(empresas)
          .where(eq(empresas.codigo, codigo));
        cacheEmpresa.set(codigo, e!.id);
        return e!.id;
      };
      const filialId = async (empresa: string, cidade: string) => {
        const k = `${empresa}|${cidade}`;
        if (cacheFilial.has(k)) return cacheFilial.get(k)!;
        let [f] = await tx
          .select({ id: filiais.id })
          .from(filiais)
          .where(and(eq(filiais.empresaId, empresa), eq(filiais.cidade, cidade)))
          .limit(1);
        if (!f) {
          [f] = await tx
            .insert(filiais)
            .values({
              empresaId: empresa,
              nome: cidade,
              cidade,
              criadoEm: agora,
              atualizadoEm: agora,
            })
            .returning({ id: filiais.id });
        }
        cacheFilial.set(k, f!.id);
        return f!.id;
      };
      const departamentoId = async (codigo: NonNullable<LinhaRelacaoVeiculo['departamento']>) => {
        if (cacheDepto.has(codigo)) return cacheDepto.get(codigo)!;
        const nome = codigo.charAt(0).toUpperCase() + codigo.slice(1);
        await tx.insert(departamentos).values({ codigo, nome }).onConflictDoNothing();
        const [d] = await tx
          .select({ id: departamentos.id })
          .from(departamentos)
          .where(eq(departamentos.codigo, codigo));
        cacheDepto.set(codigo, d!.id);
        return d!.id;
      };

      for (const l of linhas) {
        const onde = `linha ${l.linha} (${l.aba})`;
        const empresa = await empresaId(l.empresa);
        const filial = await filialId(empresa, l.cidade);
        const depto = l.departamento ? await departamentoId(l.departamento) : null;

        let condutorId: string | null | undefined = l.condutor ? undefined : null;
        if (l.condutor?.cnh) {
          const [c] = await tx
            .select({ id: condutores.id })
            .from(condutores)
            .where(eq(condutores.cnh, l.condutor.cnh))
            .limit(1);
          if (c) {
            condutorId = c.id;
            if (l.condutor.cnhValidade) {
              await tx
                .update(condutores)
                .set({ cnhValidade: l.condutor.cnhValidade, atualizadoEm: agora })
                .where(eq(condutores.id, c.id));
            }
          } else {
            r.avisos.push(
              `${onde}: condutor sem cadastro (CNH final ${finalCnh(l.condutor.cnh)}); cadastre a pessoa e reimporte para vincular.`,
            );
          }
        } else if (l.condutor) {
          r.avisos.push(`${onde}: condutor sem CNH na planilha; vínculo não feito.`);
        }

        const [existente] = await tx
          .select({ id: veiculos.id, situacao: veiculos.situacao })
          .from(veiculos)
          .where(eq(veiculos.placa, l.placa));
        const campos = {
          empresaId: empresa,
          filialId: filial,
          departamentoId: depto,
          uso: l.uso,
          ...(l.tipo && { tipo: l.tipo }),
          ...(condutorId !== undefined && { condutorId }),
          ...(l.sinistrado && { situacao: 'sinistrado' as const }),
          ...(l.marca && { marca: l.marca }),
          ...(l.modelo && { modelo: l.modelo }),
          ...(l.ano && { ano: l.ano }),
        };
        let veiculoId: string;
        if (existente) {
          await tx
            .update(veiculos)
            .set({ ...campos, atualizadoEm: agora })
            .where(eq(veiculos.id, existente.id));
          veiculoId = existente.id;
          r.atualizados++;
        } else {
          const [novo] = await tx
            .insert(veiculos)
            .values({
              placa: l.placa,
              marca: 'Não informada',
              modelo: 'Não informado',
              ano: agora.getUTCFullYear(),
              ...campos,
              criadoEm: agora,
              atualizadoEm: agora,
            })
            .returning({ id: veiculos.id });
          veiculoId = novo!.id;
          r.criados++;
          if (!l.marca || !l.modelo || !l.ano) {
            r.avisos.push(
              `${onde}: ${l.placa} criado sem marca, modelo ou ano; complete o cadastro.`,
            );
          }
        }
        const [vigente] = await tx
          .select({ tipo: contratos.tipo })
          .from(contratos)
          .where(eq(contratos.veiculoId, veiculoId))
          .orderBy(desc(contratos.inicio))
          .limit(1);
        if (vigente?.tipo !== l.contrato) {
          await tx.insert(contratos).values({ veiculoId, tipo: l.contrato, inicio: agora });
        }
      }
      return r;
    });
  }

  async aplicarOrcamento(
    linhas: LinhaCustoOperacional[],
    filialId: string,
    importacaoId: string,
    atorId: string,
    agora: Date,
  ) {
    return this.db.transaction(async (tx) => {
      const r: ResultadoAplicacao = { criados: 0, atualizados: 0, avisos: [] };
      const [filial] = await tx
        .select({ empresaId: filiais.empresaId })
        .from(filiais)
        .where(eq(filiais.id, filialId));
      const areas = new Map<string, string>();
      for (const l of linhas) {
        let area = areas.get(l.area);
        if (!area) {
          await tx
            .insert(subunidades)
            .values({ tipo: 'centro_custo', codigo: l.area, nome: l.areaNome })
            .onConflictDoNothing();
          const [s] = await tx
            .select({ id: subunidades.id })
            .from(subunidades)
            .where(and(eq(subunidades.tipo, 'centro_custo'), eq(subunidades.codigo, l.area)));
          area = s!.id;
          areas.set(l.area, area);
        }
        // só o que veio: reimportar o realizado não apaga o previsto (e vice-versa)
        const valores = {
          ...(l.previsto !== null && { previsto: l.previsto }),
          ...(l.realizado !== null && { realizado: l.realizado }),
        };
        const [gravada] = await tx
          .insert(orcamentos)
          .values({
            empresaId: filial?.empresaId ?? null,
            filialId,
            centroCustoId: area,
            categoria: l.categoria,
            origem: l.origem,
            competencia: l.competencia,
            ...valores,
            importacaoId,
            atualizadoPor: atorId,
            simulado: false,
            criadoEm: agora,
            atualizadoEm: agora,
          })
          .onConflictDoUpdate({
            target: [
              orcamentos.filialId,
              orcamentos.centroCustoId,
              orcamentos.categoria,
              orcamentos.origem,
              orcamentos.competencia,
            ],
            set: {
              ...valores,
              importacaoId,
              simulado: false,
              atualizadoPor: atorId,
              atualizadoEm: agora,
            },
          })
          .returning({ novo: sql<boolean>`(xmax = 0)` });
        if (gravada?.novo) r.criados++;
        else r.atualizados++;
      }
      return r;
    });
  }
}
