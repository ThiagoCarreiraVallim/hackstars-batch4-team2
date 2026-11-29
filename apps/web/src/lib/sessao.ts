// Sessão do usuário no servidor. Em produção vem só do Logto. Em desenvolvimento existe a
// SESSÃO SIMULADA (ver .env.example): liga com SESSAO_SIMULADA=1 ou quando o Logto não está
// configurado, para navegar nas telas mock sem Postgres/Logto. Nunca liga em produção.
import { ROLE_LABELS, isRole, type AuthUser, type Role } from '@frota/auth';
import { LogtoConfigError, getLogtoConfig, rolesFromClaims } from './logto';

export const COOKIE_PAPEL_DEMO = 'frota_papel_demo';

export interface Sessao extends AuthUser {
  nome: string;
  /** `username` do Logto (ex.: `demo_gestao_frota`, `p_<id>`); ausente na sessão simulada. */
  usuario?: string;
  papeis: Role[];
  papelRotulo: string;
  simulada: boolean;
}

type Env = Record<string, string | undefined>;

const NOMES_DEMO: Record<Role, string> = {
  condutor: 'João Pereira',
  gestor_filial: 'Carla Mendes',
  gestao_frota: 'Ana Ribeiro',
  diretoria: 'Paulo Andrade',
  financeiro: 'Beatriz Costa',
  prestador: 'Oficina credenciada',
  admin_ti: 'Lucas Ferraz',
};

function logtoConfigurado(env: Env): boolean {
  try {
    getLogtoConfig(env);
    return true;
  } catch (error) {
    if (error instanceof LogtoConfigError) return false;
    throw error;
  }
}

/** A sessão simulada só existe fora de produção. */
export function sessaoSimuladaAtiva(env: Env = process.env): boolean {
  if (env.NODE_ENV === 'production') return false;
  if (env.SESSAO_SIMULADA === '0') return false;
  return env.SESSAO_SIMULADA === '1' || !logtoConfigurado(env);
}

export function sessaoSimulada(papelCookie: string | undefined, env: Env = process.env): Sessao {
  const candidato = papelCookie ?? env.SESSAO_SIMULADA_PAPEL ?? 'gestao_frota';
  const papel: Role = isRole(candidato) ? candidato : 'gestao_frota';
  return {
    nome: NOMES_DEMO[papel],
    papeis: [papel],
    roles: [papel],
    papelRotulo: `${ROLE_LABELS[papel]} · sessão simulada`,
    simulada: true,
  };
}

export function sessaoDeClaims(claims: unknown): Sessao {
  const c = (claims ?? {}) as { name?: string; username?: string; email?: string; sub?: string };
  const papeis = rolesFromClaims(claims).filter(isRole);
  return {
    nome: c.name ?? c.username ?? c.email ?? c.sub ?? 'Usuário',
    ...(typeof c.username === 'string' ? { usuario: c.username } : {}),
    papeis,
    roles: papeis,
    papelRotulo: papeis.length
      ? `${papeis.map((p) => ROLE_LABELS[p]).join(', ')} · via Logto`
      : 'sem perfil',
    simulada: false,
  };
}

/** Lê a sessão no servidor (Server Component, Route Handler ou Server Action). */
export async function obterSessao(): Promise<Sessao | null> {
  const { cookies } = await import('next/headers');
  if (sessaoSimuladaAtiva()) {
    const jar = await cookies();
    return sessaoSimulada(jar.get(COOKIE_PAPEL_DEMO)?.value);
  }
  if (!logtoConfigurado(process.env)) return null;
  const { getLogtoContext } = await import('@logto/next/server-actions');
  const { isAuthenticated, claims } = await getLogtoContext(getLogtoConfig());
  return isAuthenticated ? sessaoDeClaims(claims) : null;
}

/** Papéis que podem gerir o número do agente de WhatsApp (Configurações › WhatsApp). */
export const PAPEIS_WHATSAPP: readonly Role[] = ['admin_ti', 'gestao_frota'];

export function podeGerirWhatsapp(sessao: Pick<Sessao, 'papeis'> | null): boolean {
  return !!sessao && sessao.papeis.some((p) => PAPEIS_WHATSAPP.includes(p));
}
