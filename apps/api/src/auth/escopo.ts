import type { Autenticado } from './usuario-atual';
/** C4: undefined = sem restrição. */
export interface Escopo {
  empresaIds?: string[];
  filialIds?: string[];
  departamentoIds?: string[];
}
// TODO(C4): stub; a issue "escopo por departamento" troca o corpo mantendo a assinatura.
export function escopoDaSessao(_usuario: Autenticado): Escopo {
  return {};
}
