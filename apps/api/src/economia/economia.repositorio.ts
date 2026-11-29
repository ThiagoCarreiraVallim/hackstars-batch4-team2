import {
  abastecimentos,
  empresas,
  filiais,
  postos,
  precosPostos,
  veiculos,
  type Db,
} from '@frota/db';
import type { GrupoAbastecimento, PrecoRede } from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, gte, inArray, lt, sql, type Column, type SQL } from 'drizzle-orm';
import type { Escopo } from '../auth/escopo';
import { DB } from '../core/tokens';

/** Recorte já resolvido: período [inicio, fim) e listas de ids (ausente = sem filtro). */
export interface RecorteEconomia {
  inicio: Date;
  fim: Date;
  empresaIds?: string[];
  filialIds?: string[];
  departamentoIds?: string[];
}

export abstract class EconomiaRepositorio {
  /**
   * Abastecimentos aprovados do recorte, agrupados por mês (Cuiabá), empresa, cidade do posto,
   * combustível, produto do Prime e preço por litro. O escopo da sessão (C4) é aplicado junto
   * com o recorte (interseção).
   */
  abstract grupos(recorte: RecorteEconomia, escopo: Escopo): Promise<GrupoAbastecimento[]>;
  /** Último preço de cada posto da rede por produto ("hoje"). */
  abstract precosRede(): Promise<PrecoRede[]>;
}

const empresaId = sql`coalesce(${filiais.empresaId}, ${veiculos.empresaId})`;

/** `IN (...)`; lista vazia = nenhuma linha (escopo fail-closed). */
function dentro(coluna: SQL | Column, ids: string[] | undefined) {
  if (ids === undefined) return undefined;
  if (ids.length === 0) return sql`false`;
  return inArray(sql`${coluna}`, ids);
}

@Injectable()
export class EconomiaRepositorioDrizzle extends EconomiaRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async grupos(r: RecorteEconomia, escopo: Escopo): Promise<GrupoAbastecimento[]> {
    const linhas = await this.db
      .select({
        mes: sql<string>`to_char(${abastecimentos.ocorridoEm} at time zone 'America/Cuiaba', 'YYYY-MM')`,
        empresa: empresas.nome,
        cidade: sql<
          string | null
        >`coalesce(nullif(trim(${abastecimentos.cidade}), ''), ${postos.cidade})`,
        combustivel: abastecimentos.combustivel,
        produtoPrime: abastecimentos.produtoPrime,
        precoLitro: abastecimentos.precoLitro,
        litros: sql<string>`sum(${abastecimentos.litros})`,
        valor: sql<string>`sum(${abastecimentos.valor})`,
        quantidade: sql<number>`count(*)::int`,
      })
      .from(abastecimentos)
      .innerJoin(veiculos, eq(veiculos.id, abastecimentos.veiculoId))
      .leftJoin(filiais, eq(filiais.id, veiculos.filialId))
      .leftJoin(empresas, eq(empresas.id, empresaId))
      .leftJoin(postos, eq(postos.id, abastecimentos.postoId))
      .where(
        and(
          eq(abastecimentos.status, 'aprovado'),
          gte(abastecimentos.ocorridoEm, r.inicio),
          lt(abastecimentos.ocorridoEm, r.fim),
          dentro(empresaId, r.empresaIds),
          dentro(veiculos.filialId, r.filialIds),
          dentro(veiculos.departamentoId, r.departamentoIds),
          dentro(empresaId, escopo.empresaIds),
          dentro(veiculos.filialId, escopo.filialIds),
          dentro(veiculos.departamentoId, escopo.departamentoIds),
        ),
      )
      .groupBy(sql`1, 2, 3, 4, 5, 6`);
    return linhas.map((l) => ({
      mes: l.mes,
      empresa: l.empresa,
      cidade: l.cidade,
      combustivel: l.combustivel,
      produtoPrime: l.produtoPrime,
      precoLitro: l.precoLitro,
      litros: Number(l.litros),
      valor: Number(l.valor),
      quantidade: l.quantidade,
    }));
  }

  async precosRede(): Promise<PrecoRede[]> {
    const linhas = await this.db
      .selectDistinctOn([precosPostos.postoId, precosPostos.produto], {
        cidade: postos.cidade,
        produto: precosPostos.produto,
        preco: precosPostos.preco,
        posto: postos.nome,
      })
      .from(precosPostos)
      .innerJoin(postos, eq(postos.id, precosPostos.postoId))
      .where(gt(precosPostos.preco, 0))
      .orderBy(precosPostos.postoId, precosPostos.produto, desc(precosPostos.atualizadoEm));
    return linhas;
  }
}
