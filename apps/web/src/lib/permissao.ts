// Guarda de página no servidor: devolve a sessão se o escopo for permitido; senão, null
// (a página mostra "sem permissão"). Esconder o link do menu não é autorização.
import { can, type Scope } from '@frota/auth';
import { obterSessao, type Sessao } from './sessao';

export async function exigirEscopo(
  escopo: Scope,
): Promise<{ sessao: Sessao | null; permitido: boolean }> {
  const sessao = await obterSessao();
  return { sessao, permitido: can(sessao, escopo) };
}
