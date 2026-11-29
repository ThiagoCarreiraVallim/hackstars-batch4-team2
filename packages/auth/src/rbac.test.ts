import { describe, expect, it } from 'vitest';
import {
  MIGRACAO_PAPEIS,
  PAPEIS_LEGADOS,
  ROLE_LABELS,
  ROLE_SCOPES,
  ROLES,
  SCOPE_NAMES,
  can,
  ehPapelLegado,
  isRole,
  migrarPapeis,
  planoMigracaoPapeis,
  scopesForRoles,
} from './rbac';

describe('RBAC', () => {
  it('tem só os 4 níveis do #127, com o rótulo de tela', () => {
    expect(ROLES).toEqual(['condutor', 'gestor_filial', 'gestao_frota', 'diretoria']);
    expect(ROLE_LABELS).toEqual({
      condutor: 'Operacional',
      gestor_filial: 'Gestor de departamento',
      gestao_frota: 'Gestor de frota',
      diretoria: 'Diretoria',
    });
  });

  it('só usa escopos declarados', () => {
    for (const scopes of Object.values(ROLE_SCOPES)) {
      for (const scope of scopes) expect(SCOPE_NAMES).toContain(scope);
    }
  });

  it('todo escopo pertence a algum nível', () => {
    const usados = new Set(Object.values(ROLE_SCOPES).flat());
    for (const scope of SCOPE_NAMES) expect(usados.has(scope), scope).toBe(true);
  });

  it('reconhece papéis válidos; legado não é papel', () => {
    expect(isRole('diretoria')).toBe(true);
    expect(isRole('root')).toBe(false);
    for (const legado of PAPEIS_LEGADOS) {
      expect(isRole(legado)).toBe(false);
      expect(ehPapelLegado(legado)).toBe(true);
    }
    expect(ehPapelLegado('condutor')).toBe(false);
  });

  it('une escopos de vários papéis e ignora desconhecidos e legados', () => {
    const scopes = scopesForRoles(['condutor', 'gestor_filial', 'hacker', 'admin_ti']);
    expect(scopes).toContain('checklists:criar');
    expect(scopes).toContain('chamados:gerir');
    expect(scopes).not.toContain('usuarios:gerir');
    expect(scopesForRoles(['admin_ti', 'financeiro', 'prestador'])).toEqual([]);
  });

  it('usuários, Logto e integrações ficam com o gestor de frota (antes admin_ti)', () => {
    for (const papel of ROLES) {
      const frota = papel === 'gestao_frota';
      expect(can({ roles: [papel] }, 'usuarios:gerir')).toBe(frota);
      expect(can({ roles: [papel] }, 'integracoes:gerir')).toBe(frota);
    }
  });

  it('fechamento: o gestor de frota gera e fecha; a diretoria aprova e reabre', () => {
    expect(can({ roles: ['gestao_frota'] }, 'fechamento:gerar')).toBe(true);
    expect(can({ roles: ['gestao_frota'] }, 'fechamento:aprovar')).toBe(false);
    expect(can({ roles: ['diretoria'] }, 'fechamento:aprovar')).toBe(true);
    expect(can({ roles: ['diretoria'] }, 'fechamento:gerar')).toBe(false);
  });

  it('dados pessoais sem máscara só com o gestor de frota', () => {
    for (const papel of ROLES) {
      expect(can({ roles: [papel] }, 'dados_pessoais:ler')).toBe(papel === 'gestao_frota');
    }
  });

  it('checklists:aprovar só para gestor de departamento e gestor de frota (C2)', () => {
    for (const papel of ROLES) {
      expect(can({ roles: [papel] }, 'checklists:aprovar')).toBe(
        papel === 'gestor_filial' || papel === 'gestao_frota',
      );
    }
  });

  it('can() prioriza escopos do access token', () => {
    expect(can({ roles: ['gestao_frota'], scopes: ['painel:ler'] }, 'usuarios:gerir')).toBe(false);
    expect(can({ scopes: ['painel:ler'] }, 'painel:ler')).toBe(true);
  });

  it('can() nega por padrão', () => {
    expect(can(null, 'painel:ler')).toBe(false);
    expect(can({}, 'painel:ler')).toBe(false);
  });
});

describe('migração dos papéis legados (#127)', () => {
  it('admin_ti → gestao_frota, financeiro → diretoria, prestador → sem papel', () => {
    expect(MIGRACAO_PAPEIS).toEqual({
      admin_ti: 'gestao_frota',
      financeiro: 'diretoria',
      prestador: null,
    });
    expect(migrarPapeis(['admin_ti'])).toEqual(['gestao_frota']);
    expect(migrarPapeis(['financeiro'])).toEqual(['diretoria']);
    expect(migrarPapeis(['prestador'])).toEqual([]);
  });

  it('junta com os níveis que a pessoa já tinha, sem repetir, na ordem de ROLES', () => {
    expect(migrarPapeis(['diretoria', 'admin_ti', 'gestao_frota', 'condutor'])).toEqual([
      'condutor',
      'gestao_frota',
      'diretoria',
    ]);
    expect(migrarPapeis(['prestador', 'condutor', 'hacker'])).toEqual(['condutor']);
    expect(migrarPapeis([])).toEqual([]);
  });

  it('plano por conta: adiciona o nível novo, tira o legado e marca quem fica sem acesso', () => {
    expect(planoMigracaoPapeis(['admin_ti', 'outro-app'])).toEqual({
      adicionar: ['gestao_frota'],
      remover: ['admin_ti'],
      semAcesso: false,
    });
    expect(planoMigracaoPapeis(['financeiro', 'diretoria'])).toEqual({
      adicionar: [],
      remover: ['financeiro'],
      semAcesso: false,
    });
    expect(planoMigracaoPapeis(['prestador'])).toEqual({
      adicionar: [],
      remover: ['prestador'],
      semAcesso: true,
    });
    // idempotente: sem legado, nada muda (e quem não tinha papel não é "sem acesso" por isso)
    expect(planoMigracaoPapeis(['gestao_frota'])).toEqual({
      adicionar: [],
      remover: [],
      semAcesso: false,
    });
    expect(planoMigracaoPapeis([])).toEqual({ adicionar: [], remover: [], semAcesso: false });
  });
});
