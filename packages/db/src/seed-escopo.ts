// Escopo por setor (C4): dá setor às pessoas do seed pelo departamento do veículo fixo delas,
// a mesma regra do backfill da migração (só quando o departamento é único). Não cria
// `usuario_departamentos`: os usuários nascem no primeiro login (JIT).
import { and, inArray, isNull } from 'drizzle-orm';
import { condutores } from './schema';
import type { DadosSeed } from './seed';

/** Pessoa → departamento do(s) veículo(s) fixo(s) dela, quando todos estão no mesmo. */
export function departamentoPorPessoa(
  veiculos: Pick<DadosSeed['veiculos'][number], 'condutorId' | 'departamentoId'>[],
): Map<string, string> {
  const encontrados = new Map<string, Set<string | null>>();
  for (const v of veiculos) {
    if (!v.condutorId) continue;
    const set = encontrados.get(v.condutorId) ?? new Set<string | null>();
    set.add(v.departamentoId ?? null);
    encontrados.set(v.condutorId, set);
  }
  const resultado = new Map<string, string>();
  for (const [condutorId, departamentos] of encontrados) {
    const [unico] = departamentos;
    if (departamentos.size === 1 && unico) resultado.set(condutorId, unico);
  }
  return resultado;
}

/** Agrupa as pessoas por departamento para atualizar em poucas consultas. */
export function pessoasPorDepartamento(mapa: Map<string, string>): Map<string, string[]> {
  const grupos = new Map<string, string[]>();
  for (const [condutorId, departamentoId] of mapa) {
    grupos.set(departamentoId, [...(grupos.get(departamentoId) ?? []), condutorId]);
  }
  return grupos;
}

type Gravador = {
  update: (t: typeof condutores) => {
    set: (v: { departamentoId: string }) => { where: (c: unknown) => PromiseLike<unknown> };
  };
};

/** Preenche `condutores.departamento_id` das pessoas do seed que ainda não têm setor. */
export async function aplicarEscopoSeed(tx: unknown, dados: DadosSeed): Promise<number> {
  const db = tx as Gravador;
  const grupos = pessoasPorDepartamento(departamentoPorPessoa(dados.veiculos));
  let total = 0;
  for (const [departamentoId, ids] of grupos) {
    await db
      .update(condutores)
      .set({ departamentoId })
      .where(and(inArray(condutores.id, ids), isNull(condutores.departamentoId)));
    total += ids.length;
  }
  return total;
}
