// C4 no checklist semanal: a área da sessão (`escopoDaSessao`) e os setores de cada gestor de
// filial (`usuario_departamentos`), para avisar só quem cuida do departamento do veículo.
import { usuarioDepartamentos, usuarios, type Db } from '@frota/db';
import { eq } from 'drizzle-orm';
import { escopoDaSessao, type Escopo } from '../../auth/escopo';
import type { Autenticado } from '../../auth/usuario-atual';

/** Porta injetável (o teste troca por um dublê que restringe). */
export interface PortaEscopo {
  escopoDaSessao: (usuario: Autenticado) => Escopo;
  /** Setores do gestor pela pessoa (`condutores.id`). `undefined` = sem restrição. */
  departamentosDoGestor: (pessoaId: string) => Promise<string[] | undefined>;
}

export const ESCOPO = Symbol('ESCOPO_C4');

/**
 * Escopo real do C4. Gestor sem setores (ou sem login vinculado à pessoa) vê a filial inteira,
 * como em `escopoDoUsuario`: devolve `undefined`.
 */
export function criarEscopo(db: Db): PortaEscopo {
  return {
    escopoDaSessao,
    async departamentosDoGestor(pessoaId) {
      const linhas = await db
        .select({ id: usuarioDepartamentos.departamentoId })
        .from(usuarioDepartamentos)
        .innerJoin(usuarios, eq(usuarios.id, usuarioDepartamentos.usuarioId))
        .where(eq(usuarios.condutorId, pessoaId));
      return linhas.length ? [...new Set(linhas.map((l) => l.id))] : undefined;
    },
  };
}
