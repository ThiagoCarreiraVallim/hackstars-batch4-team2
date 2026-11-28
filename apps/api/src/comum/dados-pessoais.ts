// R1 (LGPD): ponto único que decide se a resposta pode trazer CPF/CNH sem máscara.
// Mascarado por padrão; sem máscara só quando a pessoa PEDE (`revelar=true`) E tem o escopo
// `dados_pessoais:ler`. Token de serviço (agente/MCP) nunca vê sem máscara.
// TODO(RBAC): quando o AuthGuard checar escopo por rota, este continua valendo para o campo.
import { can } from '@frota/auth';
import type { Autenticado } from '../auth/usuario-atual';

export const ESCOPO_DADOS_PESSOAIS = 'dados_pessoais:ler';

export function podeVerDadosPessoais(usuario: Autenticado): boolean {
  if (usuario.tipo !== 'pessoa') return false;
  return can({ roles: usuario.papeis, scopes: usuario.escopos }, ESCOPO_DADOS_PESSOAIS);
}

/** true só se pediu e pode. Pediu sem poder = continua mascarado (sem erro). */
export function revelarDadosPessoais(usuario: Autenticado, pediu: boolean): boolean {
  return pediu && podeVerDadosPessoais(usuario);
}
