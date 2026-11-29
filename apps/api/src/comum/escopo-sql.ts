// Aplica o escopo de dados (C4) nas consultas Drizzle e junta o filtro pedido com o escopo
// da sessão. A regra em si está em @frota/auth (`restringir`).
import { restringir, type FiltroEscopo, type FiltroRestrito } from '@frota/auth';
import { and, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { escopoDaSessao } from '../auth/escopo';
import type { Autenticado } from '../auth/usuario-atual';

export type { FiltroRestrito };

/** Interseção do filtro pedido com o escopo da sessão (`vazio` = a rota devolve lista vazia). */
export function restricaoDaSessao(filtro: FiltroEscopo, usuario: Autenticado): FiltroRestrito {
  return restringir(filtro, escopoDaSessao(usuario));
}

/** Para tabelas sem setor (filiais, orçamento): só a filial e a empresa do escopo valem. */
export function semSetor(restricao?: FiltroRestrito): FiltroRestrito | undefined {
  if (!restricao) return undefined;
  const { departamentoIds: _d, incluirSemDepartamento: _i, ...resto } = restricao;
  return resto;
}

export interface ColunasEscopo {
  empresaId?: AnyPgColumn;
  filialId?: AnyPgColumn;
  departamentoId?: AnyPgColumn;
}

/**
 * Condição SQL do escopo. `undefined` = sem restrição. Registro sem departamento continua
 * visível quando a restrição pede (`incluirSemDepartamento`). Se a restrição exige uma
 * dimensão que a tabela não tem, falha em vez de deixar passar tudo.
 */
export function condicaoEscopo(
  restricao: FiltroRestrito | undefined,
  colunas: ColunasEscopo,
): SQL | undefined {
  if (!restricao) return undefined;
  if (restricao.vazio) return sql`false`;
  const exigir = (ids: string[] | undefined, coluna: AnyPgColumn | undefined, nome: string) => {
    if (!ids) return undefined;
    if (!coluna) throw new Error(`Escopo por ${nome} sem a coluna correspondente na consulta.`);
    return coluna;
  };
  const empresa = exigir(restricao.empresaIds, colunas.empresaId, 'empresa');
  const filial = exigir(restricao.filialIds, colunas.filialId, 'filial');
  const departamento = exigir(restricao.departamentoIds, colunas.departamentoId, 'departamento');
  return and(
    empresa ? inArray(empresa, restricao.empresaIds!) : undefined,
    filial ? inArray(filial, restricao.filialIds!) : undefined,
    departamento
      ? restricao.incluirSemDepartamento
        ? or(inArray(departamento, restricao.departamentoIds!), isNull(departamento))
        : inArray(departamento, restricao.departamentoIds!)
      : undefined,
  );
}

/**
 * Mesma regra, para repositórios em memória (testes) e filtros em JS: o registro está
 * dentro da restrição?
 */
export function dentroDoEscopo(
  restricao: FiltroRestrito | undefined,
  registro: { empresaId?: string | null; filialId?: string | null; departamentoId?: string | null },
): boolean {
  if (!restricao) return true;
  if (restricao.vazio) return false;
  if (restricao.empresaIds && !restricao.empresaIds.includes(registro.empresaId ?? ''))
    return false;
  if (restricao.filialIds && !restricao.filialIds.includes(registro.filialId ?? '')) return false;
  if (restricao.departamentoIds) {
    const d = registro.departamentoId ?? null;
    if (d === null) return restricao.incluirSemDepartamento === true;
    return restricao.departamentoIds.includes(d);
  }
  return true;
}
