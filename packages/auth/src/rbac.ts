// Papéis (PLANNING.md §5) e escopos da API "Frota". Fonte única para o app, o backend
// e o script infra/logto/bootstrap.ts, que cria tudo isso no Logto.

export const ROLES = [
  'condutor',
  'gestor_filial',
  'gestao_frota',
  'diretoria',
  'financeiro',
  'prestador',
  'admin_ti',
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  condutor: 'Condutor',
  gestor_filial: 'Gestor de filial',
  gestao_frota: 'Gestão de frota',
  diretoria: 'Diretoria',
  financeiro: 'Financeiro',
  prestador: 'Prestador / locadora',
  admin_ti: 'Administrador de TI',
};

/** Escopos (permissões) do recurso de API no Logto, formato `recurso:acao`. */
export const SCOPES = {
  'veiculos:ler': 'Ver veículos e ficha 360°',
  'veiculos:editar': 'Cadastrar e editar veículos',
  'checklists:criar': 'Realizar checklist',
  'checklists:ler': 'Ver checklists e evidências',
  'checklists:aprovar': 'Aprovar checklist semanal entregue fora do prazo',
  'chamados:criar': 'Abrir chamados',
  'chamados:gerir': 'Atender e encerrar chamados',
  'manutencoes:ler': 'Ver manutenções',
  'manutencoes:editar': 'Registrar manutenções e serviços',
  'multas:ler': 'Ver multas',
  'multas:editar': 'Registrar e tratar multas',
  'documentos:ler': 'Ver documentos',
  'documentos:enviar': 'Enviar documentos e faturas',
  'fechamento:gerar': 'Gerar o pacote mensal',
  'fechamento:aprovar': 'Aprovar o pacote mensal',
  'painel:ler': 'Ver painéis e indicadores',
  'telemetria:ler': 'Ver rotas e telemetria (R6)',
  'dados_pessoais:ler': 'Ver CPF/CNH sem máscara (R1)',
  'integracoes:gerir': 'Configurar integrações e importações',
  'usuarios:gerir': 'Gerir perfis e permissões',
  'auditoria:ler': 'Consultar trilha de auditoria',
  'acessos:resetar': 'Resetar senha e gerar acesso de pessoas da sua área',
} as const;
export type Scope = keyof typeof SCOPES;
export const SCOPE_NAMES = Object.keys(SCOPES) as Scope[];

/** Mapa papel → escopos. Restrição por filial/vínculo é regra de dados, feita no backend. */
export const ROLE_SCOPES: Record<Role, readonly Scope[]> = {
  condutor: ['veiculos:ler', 'checklists:criar', 'chamados:criar'],
  gestor_filial: [
    'veiculos:ler',
    'checklists:ler',
    'checklists:aprovar',
    'chamados:criar',
    'chamados:gerir',
    'manutencoes:ler',
    'multas:ler',
    'documentos:ler',
    'painel:ler',
    'telemetria:ler',
    'acessos:resetar',
  ],
  gestao_frota: [
    'veiculos:ler',
    'veiculos:editar',
    'checklists:criar',
    'checklists:ler',
    'checklists:aprovar',
    'chamados:criar',
    'chamados:gerir',
    'manutencoes:ler',
    'manutencoes:editar',
    'multas:ler',
    'multas:editar',
    'documentos:ler',
    'documentos:enviar',
    'fechamento:gerar',
    'painel:ler',
    'telemetria:ler',
    'dados_pessoais:ler',
    'auditoria:ler',
    'acessos:resetar',
  ],
  diretoria: ['veiculos:ler', 'painel:ler', 'fechamento:aprovar', 'auditoria:ler'],
  financeiro: [
    'documentos:ler',
    'documentos:enviar',
    'manutencoes:ler',
    'multas:ler',
    'fechamento:gerar',
    'fechamento:aprovar',
    'painel:ler',
  ],
  prestador: ['documentos:ler', 'documentos:enviar', 'manutencoes:ler', 'manutencoes:editar'],
  admin_ti: ['integracoes:gerir', 'usuarios:gerir', 'auditoria:ler', 'painel:ler'],
};

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

/** União dos escopos dos papéis conhecidos (papéis desconhecidos são ignorados). */
export function scopesForRoles(roles: readonly string[]): Scope[] {
  const scopes = new Set<Scope>();
  for (const role of roles) {
    if (isRole(role)) ROLE_SCOPES[role].forEach((scope) => scopes.add(scope));
  }
  return SCOPE_NAMES.filter((scope) => scopes.has(scope));
}

export interface AuthUser {
  /** Papéis (claim `roles` do ID token do Logto). */
  roles?: readonly string[];
  /** Escopos concedidos (claim `scope` do access token da API). */
  scopes?: readonly string[];
}

/**
 * Decide se o usuário pode executar `action`. Se o token traz escopos (access token da API),
 * eles mandam; senão, deriva dos papéis. Nega por padrão.
 */
export function can(user: AuthUser | null | undefined, action: Scope): boolean {
  if (!user) return false;
  if (user.scopes && user.scopes.length > 0) return user.scopes.includes(action);
  return scopesForRoles(user.roles ?? []).includes(action);
}
