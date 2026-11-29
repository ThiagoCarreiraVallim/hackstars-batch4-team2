import { departamentos, empresas, filiais, subunidades, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, ilike, inArray, like, or, sql } from 'drizzle-orm';
import { condicaoEscopo, semSetor, type FiltroRestrito } from '../comum/escopo-sql';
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

export interface FiltroDepartamentosRepo {
  incluirInativos: boolean;
  ids?: string[];
}

export abstract class EstruturaRepositorio {
  abstract empresas(): Promise<EmpresaResposta[]>;
  abstract empresaPorId(id: string): Promise<EmpresaResposta | null>;
  abstract filiais(filtros: FiltrosFiliais, restricao?: FiltroRestrito): Promise<FilialResposta[]>;
  abstract filialPorId(id: string): Promise<FilialResposta | null>;
  abstract criarFilial(dados: CriarFilial, agora: Date): Promise<FilialResposta>;
  abstract atualizarFilial(
    id: string,
    dados: AtualizarFilial,
    agora: Date,
  ): Promise<FilialResposta | null>;
  /** `ids` restringe aos departamentos do escopo; sem `incluirInativos` só vêm os ativos. */
  abstract departamentos(filtro: FiltroDepartamentosRepo): Promise<DepartamentoResposta[]>;
  abstract departamentoPorId(id: string): Promise<DepartamentoResposta | null>;
  /** Departamento com esse nome, sem diferença de caixa. */
  abstract departamentoPorNome(nome: string): Promise<{ id: string } | null>;
  /** Códigos já usados que são `base` ou `base_N` (para escolher o próximo slug livre). */
  abstract codigosDepartamento(base: string): Promise<string[]>;
  abstract criarDepartamento(
    dados: { codigo: string; nome: string },
    agora: Date,
  ): Promise<DepartamentoResposta>;
  abstract atualizarDepartamento(
    id: string,
    dados: { nome?: string; ativo?: boolean },
    agora: Date,
  ): Promise<DepartamentoResposta | null>;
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
const contar = (tabela: string, coluna: string, pai: string, extra = '') =>
  sql<number>`(select cast(count(*) as int) from ${sql.raw(`"${tabela}" as "sub"`)} where ${sql.raw(`"sub"."${coluna}" = "${pai}"."id"${extra}`)})`;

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
        veiculos: contar('veiculos', 'filial_id', 'filiais'),
        simulado: filiais.simulado,
        criadoEm: filiais.criadoEm,
        atualizadoEm: filiais.atualizadoEm,
      })
      .from(filiais);
  }

  filiais(f: FiltrosFiliais, restricao?: FiltroRestrito) {
    const busca = f.busca && `%${f.busca}%`;
    return this.consultaFiliais()
      .where(
        and(
          condicaoEscopo(semSetor(restricao), {
            empresaId: filiais.empresaId,
            filialId: filiais.id,
          }),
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

  private consultaDepartamentos() {
    return this.db
      .select({
        id: departamentos.id,
        codigo: departamentos.codigo,
        nome: departamentos.nome,
        ativo: departamentos.ativo,
        pessoas: contar('condutores', 'departamento_id', 'departamentos', ' and "sub"."ativo"'),
        veiculos: contar(
          'veiculos',
          'departamento_id',
          'departamentos',
          ` and "sub"."situacao" <> 'inativo'`,
        ),
      })
      .from(departamentos);
  }
  departamentos({ incluirInativos, ids }: FiltroDepartamentosRepo) {
    return this.consultaDepartamentos()
      .where(
        and(
          incluirInativos ? undefined : eq(departamentos.ativo, true),
          ids ? inArray(departamentos.id, ids) : undefined,
        ),
      )
      .orderBy(desc(departamentos.ativo), asc(departamentos.nome));
  }
  async departamentoPorId(id: string) {
    const [linha] = await this.consultaDepartamentos().where(eq(departamentos.id, id));
    return linha ?? null;
  }
  async departamentoPorNome(nome: string) {
    const [linha] = await this.db
      .select({ id: departamentos.id })
      .from(departamentos)
      .where(sql`lower(${departamentos.nome}) = lower(${nome})`);
    return linha ?? null;
  }
  async codigosDepartamento(base: string) {
    const linhas = await this.db
      .select({ codigo: departamentos.codigo })
      .from(departamentos)
      .where(or(eq(departamentos.codigo, base), like(departamentos.codigo, `${base}\\_%`)));
    return linhas.map((l) => l.codigo);
  }
  async criarDepartamento(dados: { codigo: string; nome: string }, agora: Date) {
    const [novo] = await this.db
      .insert(departamentos)
      .values({ ...dados, criadoEm: agora, atualizadoEm: agora })
      .returning({ id: departamentos.id });
    return (await this.departamentoPorId(novo!.id))!;
  }
  async atualizarDepartamento(id: string, dados: { nome?: string; ativo?: boolean }, agora: Date) {
    const [alterado] = await this.db
      .update(departamentos)
      .set({ ...dados, atualizadoEm: agora })
      .where(eq(departamentos.id, id))
      .returning({ id: departamentos.id });
    return alterado ? this.departamentoPorId(id) : null;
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
