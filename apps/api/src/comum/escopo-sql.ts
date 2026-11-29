// C4: a restrição de área (restringir, de @frota/auth) vira condição do Drizzle.
import type { Restricao } from '@frota/auth';
import { and, inArray, isNull, or, sql, type AnyColumn, type SQL } from 'drizzle-orm';

export interface ColunasDeArea {
  empresaId?: AnyColumn;
  filialId?: AnyColumn;
  departamentoId?: AnyColumn;
}

/** Sem restrição: o padrão de quem não passa escopo (chamadas internas já filtradas). */
export const SEM_RESTRICAO: Restricao = Object.freeze({
  incluirSemDepartamento: false,
  vazio: false,
});

/**
 * Condição SQL da área: `vazio` vira `false`; departamento aceita também o `NULL` quando
 * `incluirSemDepartamento`. Coluna ausente na tabela = aquele nível não se aplica.
 */
export function condicaoDeArea(r: Restricao, colunas: ColunasDeArea): SQL | undefined {
  if (r.vazio) return sql`false`;
  const { empresaId, filialId, departamentoId } = colunas;
  let departamento: SQL | undefined;
  if (departamentoId && r.departamentoIds) {
    const dentro = inArray(departamentoId, r.departamentoIds);
    departamento = r.incluirSemDepartamento ? or(dentro, isNull(departamentoId)) : dentro;
  }
  return and(
    empresaId && r.empresaIds ? inArray(empresaId, r.empresaIds) : undefined,
    filialId && r.filialIds ? inArray(filialId, r.filialIds) : undefined,
    departamento,
  );
}
