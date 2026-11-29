// TODO(C4): trocar pelo escopoDaSessao da issue de escopo por departamento (#57). Mesma
// assinatura; o resto do módulo de indicadores não muda.
import type { Autenticado } from '../auth/usuario-atual';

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

/** Porta injetável (o teste troca por um dublê que restringe). */
export const ESCOPO_INDICADORES = Symbol('ESCOPO_INDICADORES');
export type PortaEscopoIndicadores = (usuario: Autenticado) => EscopoSessao;
