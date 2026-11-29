import { describe, expect, it } from 'vitest';
import { ROLE_LABELS, ROLE_SCOPES, ROLES, SCOPE_NAMES, can, isRole, scopesForRoles } from './rbac';

describe('RBAC', () => {
  it('tem os 7 papéis do PLANNING.md §5, todos com rótulo', () => {
    expect(ROLES).toEqual([
      'condutor',
      'gestor_filial',
      'gestao_frota',
      'diretoria',
      'financeiro',
      'prestador',
      'admin_ti',
    ]);
    for (const role of ROLES) expect(ROLE_LABELS[role]).toBeTruthy();
  });

  it('só usa escopos declarados', () => {
    for (const scopes of Object.values(ROLE_SCOPES)) {
      for (const scope of scopes) expect(SCOPE_NAMES).toContain(scope);
    }
  });

  it('reconhece papéis válidos', () => {
    expect(isRole('diretoria')).toBe(true);
    expect(isRole('root')).toBe(false);
  });

  it('une escopos de vários papéis e ignora desconhecidos', () => {
    const scopes = scopesForRoles(['condutor', 'prestador', 'hacker']);
    expect(scopes).toContain('checklists:criar');
    expect(scopes).toContain('documentos:enviar');
    expect(scopes).not.toContain('usuarios:gerir');
  });

  it('can() deriva permissões dos papéis', () => {
    expect(can({ roles: ['condutor'] }, 'checklists:criar')).toBe(true);
    expect(can({ roles: ['condutor'] }, 'dados_pessoais:ler')).toBe(false);
    expect(can({ roles: ['gestao_frota'] }, 'dados_pessoais:ler')).toBe(true);
    expect(can({ roles: ['diretoria'] }, 'fechamento:aprovar')).toBe(true);
  });

  it('checklists:aprovar só para gestor de filial e gestão de frota (C2)', () => {
    expect(can({ roles: ['gestor_filial'] }, 'checklists:aprovar')).toBe(true);
    expect(can({ roles: ['gestao_frota'] }, 'checklists:aprovar')).toBe(true);
    for (const role of ROLES.filter((r) => r !== 'gestor_filial' && r !== 'gestao_frota')) {
      expect(can({ roles: [role] }, 'checklists:aprovar')).toBe(false);
    }
  });

  it('acessos:resetar só para gestor de filial e gestão de frota', () => {
    expect(can({ roles: ['gestor_filial'] }, 'acessos:resetar')).toBe(true);
    expect(can({ roles: ['gestao_frota'] }, 'acessos:resetar')).toBe(true);
    expect(can({ roles: ['condutor'] }, 'acessos:resetar')).toBe(false);
    expect(can({ roles: ['admin_ti'] }, 'acessos:resetar')).toBe(false);
  });

  it('can() prioriza escopos do access token', () => {
    expect(can({ roles: ['admin_ti'], scopes: ['painel:ler'] }, 'usuarios:gerir')).toBe(false);
    expect(can({ scopes: ['painel:ler'] }, 'painel:ler')).toBe(true);
  });

  it('can() nega por padrão', () => {
    expect(can(null, 'painel:ler')).toBe(false);
    expect(can({}, 'painel:ler')).toBe(false);
  });
});
