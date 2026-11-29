// Monta o cliente da API de departamentos com o token certo (mesmo caminho de
// usuarios/cliente.ts). Na sessão simulada não há token: a API precisa de AUTH_DISABLED=1.
import { getLogtoConfig } from '../logto';
import { sessaoSimuladaAtiva } from '../sessao';
import { urlDaApi } from '../usuarios/cliente';
import { DepartamentosApi } from './api';

type Env = Record<string, string | undefined>;

export function criarDepartamentosApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): DepartamentosApi {
  return new DepartamentosApi(urlDaApi(env), obterToken, http);
}

/** `acao` para Server Actions; `pagina` para Server Components (só leem o cookie). */
export function obterDepartamentosApi(contexto: 'pagina' | 'acao'): DepartamentosApi {
  return criarDepartamentosApi(async () => {
    if (sessaoSimuladaAtiva()) return undefined;
    const config = getLogtoConfig();
    const recurso = process.env.LOGTO_API_RESOURCE;
    if (!recurso) throw new Error('Defina LOGTO_API_RESOURCE em apps/web/.env.local');
    const logto = await import('@logto/next/server-actions');
    return contexto === 'acao'
      ? logto.getAccessToken(config, recurso)
      : logto.getAccessTokenRSC(config, recurso);
  });
}

/**
 * Departamentos ativos como opções de setor (formulário de usuário). Falha da API vira lista
 * vazia: o formulário continua e a API recusa salvar gestor sem setor.
 */
export async function carregarSetoresAtivos(
  api: Pick<DepartamentosApi, 'listar'> = obterDepartamentosApi('pagina'),
): Promise<{ id: string; nome: string }[]> {
  try {
    return (await api.listar()).filter((d) => d.ativo).map(({ id, nome }) => ({ id, nome }));
  } catch {
    return [];
  }
}

/**
 * Opções do filtro de departamento (/veiculos) vindas de GET /departamentos: a API já devolve
 * só os setores do gestor de filial. Valor = código (as telas mock filtram por ele).
 */
export async function opcoesDepartamento(
  api: Pick<DepartamentosApi, 'listar'> = obterDepartamentosApi('pagina'),
): Promise<{ valor: string; rotulo: string }[]> {
  try {
    return (await api.listar()).map((d) => ({ valor: d.codigo, rotulo: d.nome }));
  } catch {
    return [];
  }
}
