// Níveis de acesso (issue #127) e escopos da API "Frota". Fonte única para o app, o backend
// e o script infra/logto/bootstrap.ts, que cria tudo isso no Logto. O que cada nível faz está
// na matriz de `matriz.ts`; os escopos abaixo a implementam.

/**
 * Os 4 níveis. Os códigos ficam os de antes (banco, tokens e agente); nas telas vale o
 * rótulo de ROLE_LABELS.
 */
export const ROLES = ['condutor', 'gestor_filial', 'gestao_frota', 'diretoria'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  condutor: 'Operacional',
  gestor_filial: 'Gestor de departamento',
  gestao_frota: 'Gestor de frota',
  diretoria: 'Diretoria',
};

/** Papéis que deixaram de existir (#127). Ficam no enum do banco, sem uso. */
export const PAPEIS_LEGADOS = ['financeiro', 'prestador', 'admin_ti'] as const;
export type PapelLegado = (typeof PAPEIS_LEGADOS)[number];

/** Para onde vai quem tinha um papel legado; null = perde o papel (fica sem acesso). */
export const MIGRACAO_PAPEIS: Record<PapelLegado, Role | null> = {
  admin_ti: 'gestao_frota',
  financeiro: 'diretoria',
  prestador: null,
};

export function ehPapelLegado(value: string): value is PapelLegado {
  return (PAPEIS_LEGADOS as readonly string[]).includes(value);
}

/**
 * Papéis depois da migração do #127: legado vira o nível novo, desconhecido sai, sem repetir,
 * na ordem de ROLES.
 */
export function migrarPapeis(papeis: readonly string[]): Role[] {
  const novos = new Set<Role>();
  for (const p of papeis) {
    if (isRole(p)) novos.add(p);
    else if (ehPapelLegado(p)) {
      const destino = MIGRACAO_PAPEIS[p];
      if (destino) novos.add(destino);
    }
  }
  return ROLES.filter((r) => novos.has(r));
}

export interface PlanoMigracaoPapeis {
  /** Níveis novos que a pessoa ainda não tem (de MIGRACAO_PAPEIS). */
  adicionar: Role[];
  /** Papéis legados a tirar. */
  remover: PapelLegado[];
  /** Depois da migração a pessoa fica sem nenhum dos 4 níveis (só tinha `prestador`). */
  semAcesso: boolean;
}

/**
 * O que muda nos papéis de uma conta (nomes dos papéis no Logto). Papéis de outros apps ficam.
 * Idempotente: sem legado, nada a fazer.
 */
export function planoMigracaoPapeis(atuais: readonly string[]): PlanoMigracaoPapeis {
  const remover = PAPEIS_LEGADOS.filter((p) => atuais.includes(p));
  const depois = migrarPapeis(atuais);
  return {
    adicionar: depois.filter((r) => !atuais.includes(r)),
    remover,
    semAcesso: remover.length > 0 && depois.length === 0,
  };
}

/** Escopos (permissões) do recurso de API no Logto, formato `recurso:acao`. */
export const SCOPES = {
  'veiculos:ler': 'Ver veículos e ficha 360°',
  'veiculos:editar': 'Cadastrar e editar veículos, pessoas, regras e departamentos',
  'checklists:criar': 'Fazer o checklist semanal',
  'checklists:ler': 'Ver checklists e evidências',
  'checklists:aprovar': 'Aprovar checklist semanal entregue fora do prazo',
  'chamados:criar': 'Abrir chamados com fotos',
  'chamados:gerir': 'Tratar chamados no quadro',
  'abastecimentos:ler': 'Ver extrato de abastecimento e postos',
  'manutencoes:ler': 'Ver manutenções',
  'manutencoes:editar': 'Registrar manutenções e serviços',
  'multas:ler': 'Ver multas',
  'multas:editar': 'Registrar e tratar multas',
  'documentos:ler': 'Ver documentos e baixar o CRLV',
  'documentos:enviar': 'Enviar documentos e faturas',
  'fechamento:gerar': 'Gerar e fechar o pacote mensal e lançar orçamentos',
  'fechamento:aprovar': 'Aprovar e reabrir o pacote mensal',
  'painel:ler': 'Ver painéis, gastos, bloqueios, metas e custo por km',
  'telemetria:ler': 'Ver rotas e telemetria (R6)',
  'dados_pessoais:ler': 'Ver CPF/CNH sem máscara (R1)',
  'integracoes:gerir': 'Configurar integrações e importações',
  'usuarios:gerir': 'Gerir usuários e níveis de acesso',
  'auditoria:ler': 'Consultar trilha de auditoria',
  'acessos:resetar': 'Trocar a senha de alguém (gerar senha temporária)',
} as const;
export type Scope = keyof typeof SCOPES;
export const SCOPE_NAMES = Object.keys(SCOPES) as Scope[];

/**
 * Mapa nível → escopos (matriz do #127). Restrição por filial, setor e vínculo é regra de
 * dados, feita no backend (escopo.ts).
 */
export const ROLE_SCOPES: Record<Role, readonly Scope[]> = {
  condutor: ['veiculos:ler', 'checklists:criar', 'chamados:criar', 'abastecimentos:ler'],
  gestor_filial: [
    'veiculos:ler',
    'checklists:ler',
    'checklists:aprovar',
    'chamados:criar',
    'chamados:gerir',
    'abastecimentos:ler',
    'manutencoes:ler',
    'multas:ler',
    'painel:ler',
    'telemetria:ler',
    'acessos:resetar',
  ],
  gestao_frota: [
    'veiculos:ler',
    'veiculos:editar',
    'checklists:ler',
    'checklists:aprovar',
    'chamados:criar',
    'chamados:gerir',
    'abastecimentos:ler',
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
    'integracoes:gerir',
    'usuarios:gerir',
    'auditoria:ler',
    'acessos:resetar',
  ],
  diretoria: ['veiculos:ler', 'painel:ler', 'fechamento:aprovar', 'auditoria:ler'],
};

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

/** União dos escopos dos papéis conhecidos (papéis desconhecidos ou legados são ignorados). */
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
