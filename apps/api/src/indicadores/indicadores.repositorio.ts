// Agregações SQL do C3. O GROUP BY sai só das dimensões pedidas, de uma lista fechada de
// expressões por dimensão (nunca texto da query). Constantes de código entram como literal SQL
// (sql.raw validado) para o mesmo texto casar no SELECT e no GROUP BY.
import {
  abastecimentos,
  condutores,
  contratos,
  departamentos,
  empresas,
  filiais,
  orcamentos,
  subunidades,
  veiculos,
  type Db,
} from '@frota/db';
import type { DepartamentoCodigo } from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  or,
  sql,
  type SQL,
  type SQLWrapper,
} from 'drizzle-orm';
import { DB } from '../core/tokens';
import type { EscopoSessao } from './escopo.stub';
import type {
  CategoriaGasto,
  DimensaoBloqueio,
  DimensaoGasto,
  FiltrosSql,
  LinhaBruta,
} from './indicadores.schema';
import { AREA_DEPARTAMENTO, categoriasOrcamento } from './mapas';

export interface ResumoEmpresa {
  empresaId: string;
  empresa: string;
  veiculos: number;
  ativos: number;
  proprios: number;
  locados: number;
  condutores: number;
  abastecimentos: number;
  bloqueios: number;
  gasto: number;
}

export interface OpcoesIndicadores {
  empresas: { id: string; codigo: string; nome: string }[];
  filiais: {
    id: string;
    nome: string;
    unidadePrime: string | null;
    cidade: string;
    empresaId: string | null;
  }[];
  departamentos: { id: string; codigo: string; nome: string }[];
}

export interface OrigemPlanilha {
  manutencao: boolean;
  locacao: boolean;
}

export abstract class IndicadoresRepositorio {
  /** Combustível (abastecimentos aprovados): dims + valor, litros e quantidade. */
  abstract combustivel(dims: DimensaoGasto[], f: FiltrosSql): Promise<LinhaBruta[]>;
  /**
   * Manutenção e locação (`orcamentos.realizado`). Categoria em `planilha` = só linhas não
   * simuladas; senão, tudo (o realizado simulado do seed).
   */
  abstract custos(
    dims: DimensaoGasto[],
    f: FiltrosSql,
    planilha: OrigemPlanilha,
  ): Promise<LinhaBruta[]>;
  /** Há realizado importado da planilha (não simulado, com importação) no período e escopo? */
  abstract origemPlanilha(f: FiltrosSql): Promise<OrigemPlanilha>;
  /**
   * Recusados: dims (sem `regra`) + `codigoBloqueio`, `mensagemPrime` e `motivoRecusa` quando
   * `regra` é pedida, e `quantidade`.
   */
  abstract bloqueios(dims: DimensaoBloqueio[], f: FiltrosSql): Promise<LinhaBruta[]>;
  /** Base por empresa (frota, condutores, abastecimentos e gasto de combustível no período). */
  abstract empresas(f: FiltrosSql): Promise<ResumoEmpresa[]>;
  /** Empresas, filiais e departamentos para os filtros, dentro do escopo. */
  abstract opcoes(escopo: EscopoSessao): Promise<OpcoesIndicadores>;
}

/** Literal SQL de uma constante do código (só [a-z0-9_]). */
function literal(valor: string): SQL {
  if (!/^[a-z0-9_]+$/.test(valor)) throw new Error(`literal inválido: ${valor}`);
  return sql.raw(`'${valor}'`);
}
const listaLiteral = (valores: string[]) => sql.join(valores.map(literal), sql`, `);

const SEM_ACENTO_DE = 'áàâãäéèêëíìîïóòôõöúùûüç';
const SEM_ACENTO_PARA = 'aaaaaeeeeiiiiooooouuuuc';
const semAcento = (v: SQLWrapper | string) =>
  sql`translate(lower(${v}), ${SEM_ACENTO_DE}, ${SEM_ACENTO_PARA})`;

const cidade = sql`coalesce(nullif(trim(${filiais.cidade}), ''), 'Não informada')`;

/** Contrato vigente hoje por veículo (o mais recente). */
function contratosVigentes(db: Db) {
  return db
    .selectDistinctOn([contratos.veiculoId], {
      veiculoId: contratos.veiculoId,
      tipo: contratos.tipo,
    })
    .from(contratos)
    .where(
      and(
        lte(contratos.inicio, sql`current_date`),
        or(isNull(contratos.fim), gte(contratos.fim, sql`current_date`)),
      ),
    )
    .orderBy(contratos.veiculoId, desc(contratos.inicio))
    .as('cv');
}
type Vigentes = ReturnType<typeof contratosVigentes>;

/** Frota do veículo: vínculo do Prime; senão o contrato vigente; senão própria. */
const frotaVeiculo = (cv: Vigentes) => sql<string>`case
  when ${veiculos.vinculoPrime} in ('proprio', 'emprestado') then 'propria'
  when ${veiculos.vinculoPrime} = 'locado' then 'locada'
  when ${cv.tipo} is null or ${cv.tipo} = 'proprio' then 'propria'
  else 'locada' end`;

const mesAbastecimento = sql<string>`to_char(${abastecimentos.ocorridoEm} at time zone 'America/Cuiaba', 'YYYY-MM')`;

/** Categoria C3 da linha do orçamento (null = fora do C3, ex.: combustível do orçamento). */
const categoriaOrcamento = sql<string>`case
  when ${orcamentos.categoria}::text in (${listaLiteral(categoriasOrcamento('locacao'))}) then 'locacao'
  when ${orcamentos.categoria}::text in (${listaLiteral(categoriasOrcamento('manutencao'))}) then 'manutencao'
  end`;
const frotaOrcamento = sql<string>`case when ${orcamentos.categoria}::text = 'manutencao_frota' then 'propria' else 'locada' end`;

/** Código do departamento pela área do orçamento (AREA_DEPARTAMENTO). */
const departamentoDaArea = sql`case ${subunidades.codigo} ${sql.join(
  Object.entries(AREA_DEPARTAMENTO)
    .filter((e): e is [string, DepartamentoCodigo] => e[1] !== null)
    .map(([area, depto]) => sql`when ${literal(area)} then ${literal(depto)}`),
  sql` `,
)} end`;

type Campos = Record<string, SQL>;

/** Campo constante (ex.: categoria do combustível): vai no SELECT, fora do GROUP BY. */
const CONSTANTE = Symbol('constante');
const constante = (s: SQL) => Object.assign(s, { [CONSTANTE]: true });

/** Campos (SELECT) e grupos (GROUP BY) das dimensões pedidas. */
function montar(dims: string[], expr: Record<string, Campos>) {
  const campos: Campos = {};
  for (const d of dims) Object.assign(campos, expr[d]);
  const grupos = Object.values(campos).filter((c) => !(CONSTANTE in c));
  return { campos, grupos };
}

const empresaVeiculo = sql`coalesce(${veiculos.empresaId}, ${filiais.empresaId})`;

/** Filtros comuns de abastecimentos (aprovados ou recusados). */
function filtrosAbastecimento(f: FiltrosSql) {
  return and(
    gte(abastecimentos.ocorridoEm, f.inicio),
    lt(abastecimentos.ocorridoEm, f.fim),
    f.empresaIds ? inArray(empresaVeiculo, f.empresaIds) : undefined,
    f.cidade ? sql`${semAcento(filiais.cidade)} = ${semAcento(f.cidade)}` : undefined,
    f.filialIds ? inArray(filiais.id, f.filialIds) : undefined,
    f.departamentoIds ? inArray(veiculos.departamentoId, f.departamentoIds) : undefined,
  );
}

const sqlId = (c: SQLWrapper) => sql<string | null>`${c}`;

@Injectable()
export class IndicadoresRepositorioDrizzle extends IndicadoresRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  private comuns(cv: Vigentes): Record<string, Campos> {
    return {
      mes: { mes: mesAbastecimento },
      empresa: { empresa: sqlId(empresas.nome), empresaId: sqlId(empresas.id) },
      cidade: { cidade },
      filial: { filial: sqlId(filiais.nome), filialId: sqlId(filiais.id) },
      departamento: {
        departamento: sqlId(departamentos.nome),
        departamentoId: sqlId(departamentos.id),
      },
      frota: { frota: frotaVeiculo(cv) },
    };
  }

  async combustivel(dims: DimensaoGasto[], f: FiltrosSql): Promise<LinhaBruta[]> {
    const cv = contratosVigentes(this.db);
    const { campos, grupos } = montar(dims, {
      ...this.comuns(cv),
      categoria: { categoria: constante(sql`'combustivel'`) },
      combustivel: { combustivel: sqlId(abastecimentos.combustivel) },
    });
    const linhas = await this.db
      .select({
        ...campos,
        valor: sql<string>`coalesce(sum(${abastecimentos.valor}), 0)`,
        litros: sql<string>`coalesce(sum(${abastecimentos.litros}), 0)`,
        quantidade: sql<number>`count(*)::int`,
      })
      .from(abastecimentos)
      .innerJoin(veiculos, eq(veiculos.id, abastecimentos.veiculoId))
      .innerJoin(filiais, eq(filiais.id, veiculos.filialId))
      .leftJoin(empresas, eq(empresas.id, empresaVeiculo))
      .leftJoin(departamentos, eq(departamentos.id, veiculos.departamentoId))
      .leftJoin(cv, eq(cv.veiculoId, veiculos.id))
      .where(and(eq(abastecimentos.status, 'aprovado'), filtrosAbastecimento(f)))
      .groupBy(...grupos);
    return linhas.map((l) => ({
      ...l,
      valor: Number(l.valor),
      litros: Number(l.litros),
      quantidade: Number(l.quantidade),
    })) as LinhaBruta[];
  }

  private filtrosOrcamento(f: FiltrosSql) {
    return and(
      isNotNull(orcamentos.realizado),
      sql`(${categoriaOrcamento}) is not null`,
      gte(orcamentos.competencia, f.competenciaDe),
      lt(orcamentos.competencia, f.competenciaFim),
      f.empresaIds
        ? inArray(sql`coalesce(${orcamentos.empresaId}, ${filiais.empresaId})`, f.empresaIds)
        : undefined,
      f.cidade ? sql`${semAcento(filiais.cidade)} = ${semAcento(f.cidade)}` : undefined,
      f.filialIds ? inArray(orcamentos.filialId, f.filialIds) : undefined,
      f.departamentoIds ? inArray(departamentos.id, f.departamentoIds) : undefined,
    );
  }

  private deOrcamentos(campos: Campos) {
    return this.db
      .select(campos)
      .from(orcamentos)
      .innerJoin(filiais, eq(filiais.id, orcamentos.filialId))
      .innerJoin(subunidades, eq(subunidades.id, orcamentos.centroCustoId))
      .leftJoin(
        empresas,
        eq(empresas.id, sql`coalesce(${orcamentos.empresaId}, ${filiais.empresaId})`),
      )
      .leftJoin(departamentos, sql`${departamentos.codigo}::text = (${departamentoDaArea})`);
  }

  async custos(
    dims: DimensaoGasto[],
    f: FiltrosSql,
    planilha: OrigemPlanilha,
  ): Promise<LinhaBruta[]> {
    const cv = contratosVigentes(this.db);
    const { campos, grupos } = montar(dims, {
      ...this.comuns(cv),
      mes: { mes: sql<string>`to_char(${orcamentos.competencia}, 'YYYY-MM')` },
      categoria: { categoria: categoriaOrcamento },
      combustivel: { combustivel: constante(sql`null::text`) },
      frota: { frota: frotaOrcamento },
    });
    // Categoria com planilha importada: as linhas simuladas dela ficam de fora (não misturar).
    const soPlanilha = (['manutencao', 'locacao'] as CategoriaGasto[])
      .filter((c) => planilha[c as keyof OrigemPlanilha])
      .map((c) => sql`(${categoriaOrcamento}) = ${literal(c)}`);
    const linhas = await this.deOrcamentos({
      ...campos,
      valor: sql<string>`coalesce(sum(${orcamentos.realizado}), 0)`,
    })
      .where(
        and(
          this.filtrosOrcamento(f),
          soPlanilha.length
            ? or(eq(orcamentos.simulado, false), sql`not (${or(...soPlanilha)})`)
            : undefined,
        ),
      )
      .groupBy(...grupos);
    return linhas.map((l) => ({ ...l, valor: Number(l.valor), litros: null })) as LinhaBruta[];
  }

  async origemPlanilha(f: FiltrosSql): Promise<OrigemPlanilha> {
    const linhas = await this.deOrcamentos({ categoria: categoriaOrcamento })
      .where(
        and(
          this.filtrosOrcamento(f),
          eq(orcamentos.simulado, false),
          isNotNull(orcamentos.importacaoId),
        ),
      )
      .groupBy(categoriaOrcamento);
    const cats = new Set(linhas.map((l) => l.categoria));
    return { manutencao: cats.has('manutencao'), locacao: cats.has('locacao') };
  }

  async bloqueios(dims: DimensaoBloqueio[], f: FiltrosSql): Promise<LinhaBruta[]> {
    const cv = contratosVigentes(this.db);
    const { campos, grupos } = montar(dims, {
      ...this.comuns(cv),
      regra: {
        codigoBloqueio: sqlId(abastecimentos.codigoBloqueio),
        mensagemPrime: sqlId(abastecimentos.mensagemPrime),
        motivoRecusa: sqlId(abastecimentos.motivoRecusa),
      },
      veiculo: { veiculo: sqlId(veiculos.placa), veiculoId: sqlId(veiculos.id) },
      condutor: {
        condutor: sql<string>`coalesce(${condutores.nome}, 'Sem condutor')`,
        condutorId: sqlId(condutores.id),
      },
    });
    const linhas = await this.db
      .select({ ...campos, quantidade: sql<number>`count(*)::int` })
      .from(abastecimentos)
      .innerJoin(veiculos, eq(veiculos.id, abastecimentos.veiculoId))
      .innerJoin(filiais, eq(filiais.id, veiculos.filialId))
      .leftJoin(empresas, eq(empresas.id, empresaVeiculo))
      .leftJoin(departamentos, eq(departamentos.id, veiculos.departamentoId))
      .leftJoin(condutores, eq(condutores.id, abastecimentos.condutorId))
      .leftJoin(cv, eq(cv.veiculoId, veiculos.id))
      .where(and(eq(abastecimentos.status, 'recusado'), filtrosAbastecimento(f)))
      .groupBy(...grupos);
    return linhas.map((l) => ({ ...l, quantidade: Number(l.quantidade) })) as LinhaBruta[];
  }

  async empresas(f: FiltrosSql): Promise<ResumoEmpresa[]> {
    const cv = contratosVigentes(this.db);
    const frota = frotaVeiculo(cv);
    const filtroVeiculo = and(
      ne(veiculos.situacao, 'inativo'),
      f.empresaIds ? inArray(empresaVeiculo, f.empresaIds) : undefined,
      f.filialIds ? inArray(filiais.id, f.filialIds) : undefined,
      f.departamentoIds ? inArray(veiculos.departamentoId, f.departamentoIds) : undefined,
    );
    const empresaCondutor = sql`coalesce(${condutores.empresaId}, ${filiais.empresaId})`;
    const [lista, porFrota, porCondutor, porAbastecimento] = await Promise.all([
      this.db
        .select({ id: empresas.id, nome: empresas.nome })
        .from(empresas)
        .where(f.empresaIds ? inArray(empresas.id, f.empresaIds) : undefined)
        .orderBy(empresas.nome),
      this.db
        .select({
          empresaId: sql<string>`${empresaVeiculo}`,
          veiculos: sql<number>`count(*)::int`,
          ativos: sql<number>`(count(*) filter (where ${veiculos.situacao} = 'ativo'))::int`,
          proprios: sql<number>`(count(*) filter (where (${frota}) = 'propria'))::int`,
          locados: sql<number>`(count(*) filter (where (${frota}) = 'locada'))::int`,
        })
        .from(veiculos)
        .innerJoin(filiais, eq(filiais.id, veiculos.filialId))
        .leftJoin(cv, eq(cv.veiculoId, veiculos.id))
        .where(filtroVeiculo)
        .groupBy(empresaVeiculo),
      this.db
        .select({
          empresaId: sql<string>`${empresaCondutor}`,
          condutores: sql<number>`count(*)::int`,
        })
        .from(condutores)
        .innerJoin(filiais, eq(filiais.id, condutores.filialId))
        .where(
          and(
            eq(condutores.ativo, true),
            f.empresaIds ? inArray(empresaCondutor, f.empresaIds) : undefined,
            f.filialIds ? inArray(filiais.id, f.filialIds) : undefined,
          ),
        )
        .groupBy(empresaCondutor),
      this.db
        .select({
          empresaId: sql<string>`${empresaVeiculo}`,
          abastecimentos: sql<number>`(count(*) filter (where ${abastecimentos.status} = 'aprovado'))::int`,
          bloqueios: sql<number>`(count(*) filter (where ${abastecimentos.status} = 'recusado'))::int`,
          gasto: sql<string>`coalesce(sum(${abastecimentos.valor}) filter (where ${abastecimentos.status} = 'aprovado'), 0)`,
        })
        .from(abastecimentos)
        .innerJoin(veiculos, eq(veiculos.id, abastecimentos.veiculoId))
        .innerJoin(filiais, eq(filiais.id, veiculos.filialId))
        .where(filtrosAbastecimento(f))
        .groupBy(empresaVeiculo),
    ]);
    const por = <T extends { empresaId: string }>(linhas: T[]) =>
      new Map(linhas.map((l) => [l.empresaId, l]));
    const fr = por(porFrota);
    const co = por(porCondutor);
    const ab = por(porAbastecimento);
    return lista.map((e) => ({
      empresaId: e.id,
      empresa: e.nome,
      veiculos: Number(fr.get(e.id)?.veiculos ?? 0),
      ativos: Number(fr.get(e.id)?.ativos ?? 0),
      proprios: Number(fr.get(e.id)?.proprios ?? 0),
      locados: Number(fr.get(e.id)?.locados ?? 0),
      condutores: Number(co.get(e.id)?.condutores ?? 0),
      abastecimentos: Number(ab.get(e.id)?.abastecimentos ?? 0),
      bloqueios: Number(ab.get(e.id)?.bloqueios ?? 0),
      gasto: Number(ab.get(e.id)?.gasto ?? 0),
    }));
  }

  async opcoes(escopo: EscopoSessao): Promise<OpcoesIndicadores> {
    const [e, f, d] = await Promise.all([
      this.db
        .select({ id: empresas.id, codigo: empresas.codigo, nome: empresas.nome })
        .from(empresas)
        .where(escopo.empresaIds ? inArray(empresas.id, escopo.empresaIds) : undefined)
        .orderBy(empresas.nome),
      this.db
        .select({
          id: filiais.id,
          nome: filiais.nome,
          unidadePrime: filiais.unidadePrime,
          cidade: filiais.cidade,
          empresaId: filiais.empresaId,
        })
        .from(filiais)
        .where(
          and(
            escopo.empresaIds ? inArray(filiais.empresaId, escopo.empresaIds) : undefined,
            escopo.filialIds ? inArray(filiais.id, escopo.filialIds) : undefined,
          ),
        )
        .orderBy(filiais.unidadePrime, filiais.nome),
      this.db
        .select({ id: departamentos.id, codigo: departamentos.codigo, nome: departamentos.nome })
        .from(departamentos)
        .where(
          escopo.departamentoIds ? inArray(departamentos.id, escopo.departamentoIds) : undefined,
        )
        .orderBy(departamentos.nome),
    ]);
    return { empresas: e, filiais: f, departamentos: d };
  }
}
