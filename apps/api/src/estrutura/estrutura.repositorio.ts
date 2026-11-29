import { departamentos, empresas, filiais, subunidades, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, ilike, or, sql } from 'drizzle-orm';
import { DB } from '../core/tokens';
import type {
  AtualizarFilial,
  AtualizarSubunidade,
  CriarFilial,
  CriarSubunidade,
  DepartamentoResposta,
  EmpresaResposta,
  FilialResposta,
  FiltrosFiliais,
  FiltrosSubunidades,
  SubunidadeResposta,
} from './estrutura.schema';

export abstract class EstruturaRepositorio {
  abstract empresas(): Promise<EmpresaResposta[]>;
  abstract empresaPorId(id: string): Promise<EmpresaResposta | null>;
  abstract filiais(filtros: FiltrosFiliais): Promise<FilialResposta[]>;
  abstract filialPorId(id: string): Promise<FilialResposta | null>;
  abstract criarFilial(dados: CriarFilial, agora: Date): Promise<FilialResposta>;
  abstract atualizarFilial(
    id: string,
    dados: AtualizarFilial,
    agora: Date,
  ): Promise<FilialResposta | null>;
  abstract departamentos(): Promise<DepartamentoResposta[]>;
  abstract subunidades(filtros: FiltrosSubunidades): Promise<SubunidadeResposta[]>;
  abstract subunidadePorId(id: string): Promise<SubunidadeResposta | null>;
  abstract criarSubunidade(dados: CriarSubunidade, agora: Date): Promise<SubunidadeResposta>;
  abstract atualizarSubunidade(
    id: string,
    dados: AtualizarSubunidade,
    agora: Date,
  ): Promise<SubunidadeResposta | null>;
}

/**
 * Subconsulta correlacionada de contagem. Nomes escritos por extenso: numa consulta sem
 * join o Drizzle não qualifica as colunas e `"id"` seria o da subconsulta. Só constantes.
 */
const contar = (tabela: string, coluna: string, pai: string) =>
  sql<number>`(select cast(count(*) as int) from ${sql.raw(`"${tabela}" as "sub"`)} where ${sql.raw(`"sub"."${coluna}" = "${pai}"."id"`)})`;

@Injectable()
export class EstruturaRepositorioDrizzle extends EstruturaRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  private consultaEmpresas() {
    return this.db
      .select({
        id: empresas.id,
        codigo: empresas.codigo,
        nome: empresas.nome,
        filiais: contar('filiais', 'empresa_id', 'empresas'),
        veiculos: contar('veiculos', 'empresa_id', 'empresas'),
        simulado: empresas.simulado,
      })
      .from(empresas);
  }

  empresas() {
    return this.consultaEmpresas().orderBy(asc(empresas.nome));
  }

  async empresaPorId(id: string) {
    const [e] = await this.consultaEmpresas().where(eq(empresas.id, id));
    return e ?? null;
  }

  private consultaFiliais() {
    return this.db
      .select({
        id: filiais.id,
        empresaId: filiais.empresaId,
        nome: filiais.nome,
        cidade: filiais.cidade,
        uf: filiais.uf,
        unidadePrime: filiais.unidadePrime,
        veiculos: contar('veiculos', 'filial_id', 'filiais'),
        simulado: filiais.simulado,
        criadoEm: filiais.criadoEm,
        atualizadoEm: filiais.atualizadoEm,
      })
      .from(filiais);
  }

  filiais(f: FiltrosFiliais) {
    const busca = f.busca && `%${f.busca}%`;
    return this.consultaFiliais()
      .where(
        and(
          f.empresaId ? eq(filiais.empresaId, f.empresaId) : undefined,
          busca ? or(ilike(filiais.nome, busca), ilike(filiais.cidade, busca)) : undefined,
        ),
      )
      .orderBy(asc(filiais.cidade), asc(filiais.nome));
  }

  async filialPorId(id: string) {
    const [linha] = await this.consultaFiliais().where(eq(filiais.id, id));
    return linha ?? null;
  }

  async criarFilial(dados: CriarFilial, agora: Date) {
    const [nova] = await this.db
      .insert(filiais)
      .values({ ...dados, criadoEm: agora, atualizadoEm: agora })
      .returning({ id: filiais.id });
    return (await this.filialPorId(nova!.id))!;
  }

  async atualizarFilial(id: string, dados: AtualizarFilial, agora: Date) {
    const [alterada] = await this.db
      .update(filiais)
      .set({ ...dados, atualizadoEm: agora })
      .where(eq(filiais.id, id))
      .returning({ id: filiais.id });
    return alterada ? this.filialPorId(id) : null;
  }

  departamentos() {
    return this.db
      .select({
        id: departamentos.id,
        codigo: departamentos.codigo,
        nome: departamentos.nome,
        veiculos: contar('veiculos', 'departamento_id', 'departamentos'),
      })
      .from(departamentos)
      .orderBy(asc(departamentos.nome));
  }

  private consultaSubunidades() {
    return this.db
      .select({
        id: subunidades.id,
        tipo: subunidades.tipo,
        codigo: subunidades.codigo,
        nome: subunidades.nome,
        paiId: subunidades.paiId,
        filialId: subunidades.filialId,
        ativo: subunidades.ativo,
        veiculos: contar('veiculos', 'centro_custo_id', 'subunidades'),
        simulado: subunidades.simulado,
        criadoEm: subunidades.criadoEm,
        atualizadoEm: subunidades.atualizadoEm,
      })
      .from(subunidades);
  }

  subunidades(f: FiltrosSubunidades) {
    return this.consultaSubunidades()
      .where(
        and(
          f.tipo ? eq(subunidades.tipo, f.tipo) : undefined,
          f.filialId ? eq(subunidades.filialId, f.filialId) : undefined,
          f.paiId ? eq(subunidades.paiId, f.paiId) : undefined,
          f.ativo !== undefined ? eq(subunidades.ativo, f.ativo) : undefined,
        ),
      )
      .orderBy(asc(subunidades.tipo), asc(subunidades.nome));
  }

  async subunidadePorId(id: string) {
    const [linha] = await this.consultaSubunidades().where(eq(subunidades.id, id));
    return linha ?? null;
  }

  async criarSubunidade(dados: CriarSubunidade, agora: Date) {
    const [nova] = await this.db
      .insert(subunidades)
      .values({ ...dados, criadoEm: agora, atualizadoEm: agora })
      .returning({ id: subunidades.id });
    return (await this.subunidadePorId(nova!.id))!;
  }

  async atualizarSubunidade(id: string, dados: AtualizarSubunidade, agora: Date) {
    const [alterada] = await this.db
      .update(subunidades)
      .set({ ...dados, atualizadoEm: agora })
      .where(eq(subunidades.id, id))
      .returning({ id: subunidades.id });
    return alterada ? this.subunidadePorId(id) : null;
  }
}
