import { SCOPE_NAMES } from '@frota/auth';
import type { LogtoNextConfig } from '@logto/next';

const REQUIRED = [
  'LOGTO_ENDPOINT',
  'LOGTO_APP_ID',
  'LOGTO_APP_SECRET',
  'LOGTO_BASE_URL',
  'LOGTO_COOKIE_SECRET',
] as const;

export class LogtoConfigError extends Error {
  constructor(readonly missing: string[]) {
    super(`Logto não configurado. Defina em apps/web/.env.local: ${missing.join(', ')}`);
    this.name = 'LogtoConfigError';
  }
}

/**
 * Config do Logto lida do ambiente na hora do uso (nunca no import), para o build
 * funcionar sem Logto e sem rede.
 */
export function getLogtoConfig(
  env: Record<string, string | undefined> = process.env,
): LogtoNextConfig {
  const missing: string[] = REQUIRED.filter((key) => !env[key]);
  if (missing.length > 0) throw new LogtoConfigError(missing);

  const cookieSecret = env.LOGTO_COOKIE_SECRET!;
  if (cookieSecret.length < 32)
    throw new LogtoConfigError(['LOGTO_COOKIE_SECRET (mínimo 32 caracteres)']);

  const baseUrl = env.LOGTO_BASE_URL!.replace(/\/+$/, '');
  const resource = env.LOGTO_API_RESOURCE;
  return {
    endpoint: env.LOGTO_ENDPOINT!,
    appId: env.LOGTO_APP_ID!,
    appSecret: env.LOGTO_APP_SECRET!,
    baseUrl,
    cookieSecret,
    cookieSecure: baseUrl.startsWith('https://'),
    // 'roles' põe os papéis no ID token; os escopos da API vão no access token do recurso.
    scopes: ['email', 'roles', ...(resource ? SCOPE_NAMES : [])],
    resources: resource ? [resource] : [],
  };
}

/**
 * Config do Logto ou null quando falta variável (ex.: primeiro deploy, antes do bootstrap).
 * Outros erros propagam.
 */
export function logtoConfigOuNull(
  env: Record<string, string | undefined> = process.env,
): LogtoNextConfig | null {
  try {
    return getLogtoConfig(env);
  } catch (error) {
    if (error instanceof LogtoConfigError) return null;
    throw error;
  }
}

/** Papéis da claim `roles` do ID token (ignora valores que não são string). */
export function rolesFromClaims(claims: unknown): string[] {
  const roles = (claims as { roles?: unknown } | null | undefined)?.roles;
  return Array.isArray(roles)
    ? roles.filter((role): role is string => typeof role === 'string')
    : [];
}

export const CONTA_PATH = '/conta';
/** Depois do login: a raiz decide entre o painel e o /campo pelo papel. */
export const INICIO_PATH = '/';
export const LOGIN_PATH = '/login';
/** Tela nossa do login por celular (#56): resolve o celular e abre o Logto com o código. */
export const ENTRAR_PATH = '/entrar';
export const LOGIN_ERRO_PATH = `${CONTA_PATH}?erro=login`;

/**
 * Para onde mandar quem abre /conta sem sessão: o /entrar (celular). Depois de uma falha
 * no login (`?erro=login`) devolve null: a página mostra o aviso, sem redirect em loop.
 */
export function destinoSemSessao(erro: string | undefined): string | null {
  return erro === 'login' ? null : ENTRAR_PATH;
}

/**
 * Conclui o login no /callback e devolve para onde redirecionar. Falha (sessão de login
 * expirada, callback repetido, Logto fora do ar) volta para /conta com aviso, não 500.
 */
export async function concluirLogin(
  handleSignIn: () => Promise<void>,
  log: (message: string, error: unknown) => void = console.error,
): Promise<string> {
  try {
    await handleSignIn();
    return INICIO_PATH;
  } catch (error) {
    log('Falha ao concluir login no Logto', error);
    return LOGIN_ERRO_PATH;
  }
}
