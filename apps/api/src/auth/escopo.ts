import { escopoDoUsuario } from '@frota/auth';
import type { Autenticado } from './usuario-atual';
/** C4: undefined = sem restrição. */
export interface Escopo {
  empresaIds?: string[];
  filialIds?: string[];
  departamentoIds?: string[];
}
/**
 * Área de dados da sessão (C4): gestor de filial vê a filial e os setores dele; gestão de
 * frota, diretoria e o token de serviço veem tudo. Regra em `@frota/auth` (escopoDoUsuario).
 */
export function escopoDaSessao(usuario: Autenticado): Escopo {
  if (usuario.tipo === 'servico') return {};
  return escopoDoUsuario({
    papeis: usuario.papeis,
    filialId: usuario.filialId,
    departamentoIds: usuario.departamentoIds,
  });
}
