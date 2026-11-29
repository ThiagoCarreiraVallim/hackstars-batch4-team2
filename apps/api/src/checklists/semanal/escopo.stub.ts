// TODO(C4): stub do escopo por setor enquanto o C4 não está no main. Quando entrar, troque
// estas funções pelas do C4 (mesma assinatura); o resto do checklist semanal não muda.
import type { Autenticado } from '../../auth/usuario-atual';

/** C4: restrição da sessão. Campo ausente = sem restrição. */
export interface EscopoSessao {
  empresaIds?: string[];
  filialIds?: string[];
  departamentoIds?: string[];
}

/** C4: o que a pessoa logada (ou o token de serviço) pode ver. Stub: sem restrição. */
export function escopoDaSessao(_usuario: Autenticado): EscopoSessao {
  return {};
}

/**
 * C4: departamentos do gestor (`usuario_departamentos`). `undefined` = sem restrição. Stub:
 * sempre sem restrição.
 */
export function departamentosDoGestor(_pessoaId: string): Promise<string[] | undefined> {
  return Promise.resolve(undefined);
}

/** Porta injetável (o teste troca por um dublê que restringe). */
export interface PortaEscopo {
  escopoDaSessao: (usuario: Autenticado) => EscopoSessao;
  departamentosDoGestor: (pessoaId: string) => Promise<string[] | undefined>;
}

export const ESCOPO = Symbol('ESCOPO_C4');
export const ESCOPO_STUB: PortaEscopo = { escopoDaSessao, departamentosDoGestor };
