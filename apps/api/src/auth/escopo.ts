// Contrato C4: escopo de dados da sessão. `undefined` em uma lista = sem restrição.
// A regra está em @frota/auth (`escopoDoUsuario`); aqui só se adapta à sessão da API.
import { escopoDoUsuario, type Escopo } from '@frota/auth';
import type { Autenticado } from './usuario-atual';

export type { Escopo };

export function escopoDaSessao(usuario: Autenticado): Escopo {
  // token de serviço (agente/MCP) e AUTH_DISABLED: sem restrição de dados
  if (usuario.tipo === 'servico' || usuario.logtoId === 'dev') return {};
  return escopoDoUsuario({
    papeis: usuario.papeis,
    filialId: usuario.filialId,
    departamentoIds: usuario.departamentoIds,
  });
}
