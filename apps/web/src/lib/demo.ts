// Modo demonstração (#71): contas de teste `demo_<papel>` com entrada direta no login e troca
// de usuário de teste na barra superior. Desligado por padrão; `DEMO_ACESSO_RAPIDO=1` liga.
// A senha de demonstração nunca vai para a tela: a pessoa digita a senha no Logto. Sem I/O.
import { ROLE_LABELS, isRole, type Role } from '@frota/auth';

type Env = Record<string, string | undefined>;

/** Cookie curto que guarda a conta de teste escolhida enquanto o Logto encerra a sessão. */
export const COOKIE_TROCA_TESTE = 'frota_troca_teste';
/** Validade do cookie da troca (s): só precisa durar o logout no Logto. */
export const TROCA_TESTE_MAX_AGE = 300;

export function demoAcessoRapidoAtivo(env: Env = process.env): boolean {
  return env.DEMO_ACESSO_RAPIDO === '1';
}

export interface ContaTeste {
  papel: Role;
  rotulo: string;
  usuario: string;
}

/** Um botão por perfil na tela de login, na ordem do protótipo. */
export const CONTAS_TESTE: readonly ContaTeste[] = [
  { papel: 'condutor', rotulo: ROLE_LABELS.condutor, usuario: 'demo_condutor' },
  { papel: 'gestor_filial', rotulo: ROLE_LABELS.gestor_filial, usuario: 'demo_gestor_filial' },
  { papel: 'gestao_frota', rotulo: ROLE_LABELS.gestao_frota, usuario: 'demo_gestao_frota' },
  { papel: 'diretoria', rotulo: ROLE_LABELS.diretoria, usuario: 'demo_diretoria' },
];

/** Usuário de teste criado pelo `pnpm logto:bootstrap`: `demo_` + um papel válido. */
export function ehUsuarioTeste(usuario: string | null | undefined): usuario is string {
  return typeof usuario === 'string' && usuario.startsWith('demo_') && isRole(usuario.slice(5));
}

/** O select "Trocar usuário (teste)" só aparece com o modo ligado e para quem é `demo_*`. */
export function mostrarTrocaTeste(
  sessao: { simulada: boolean; usuario?: string } | null,
  env: Env = process.env,
): boolean {
  return (
    demoAcessoRapidoAtivo(env) && !!sessao && !sessao.simulada && ehUsuarioTeste(sessao.usuario)
  );
}

/**
 * Conta de teste que o /login deve abrir. A query `?hint=` vale primeiro; sem ela, a troca
 * pendente do cookie. Com o modo desligado ou valor que não é `demo_<papel>`, null.
 */
export function hintTeste(
  query: string | null | undefined,
  cookie: string | null | undefined,
  env: Env = process.env,
): string | null {
  if (!demoAcessoRapidoAtivo(env)) return null;
  const valor = query ?? cookie;
  return ehUsuarioTeste(valor) ? valor : null;
}

/**
 * Na raiz, sem sessão e com troca de usuário de teste pendente: segue para o /login, que
 * abre o Logto com a conta escolhida. Senão null (caminho normal).
 */
export function destinoTrocaTeste(
  logado: boolean,
  cookie: string | null | undefined,
  env: Env = process.env,
): string | null {
  return !logado && hintTeste(null, cookie, env) ? '/login' : null;
}
