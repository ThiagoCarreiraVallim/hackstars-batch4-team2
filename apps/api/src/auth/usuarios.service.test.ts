import type { VerifiedToken } from '@frota/auth';
import { ROLES } from '@frota/auth';
import { PAPEIS } from '@frota/domain';
import { describe, expect, it, vi } from 'vitest';
import { UsuariosRepositorioFalso } from '../__fixtures__/usuarios';
import type { AuditoriaService } from '../core/auditoria.service';
import type { LogtoManagement } from './logto-management';
import { UsuariosService, papelPrincipal } from './usuarios.service';

const token = (sub: string, roles: string[] = []): VerifiedToken => ({
  sub,
  clientId: 'web',
  scopes: ['veiculos:ler'],
  roles,
  payload: { sub },
});

function montar(logto: Partial<LogtoManagement> = { configurado: false }) {
  const repo = new UsuariosRepositorioFalso();
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const servico = new UsuariosService(
    repo,
    logto as LogtoManagement,
    auditoria as unknown as AuditoriaService,
  );
  return { repo, auditoria, servico };
}

describe('papéis', () => {
  it('PAPEIS do domínio = ROLES do @frota/auth', () => {
    expect([...PAPEIS]).toEqual([...ROLES]);
  });

  it('papel principal é o de maior alcance', () => {
    expect(papelPrincipal(['condutor', 'gestor_filial'])).toBe('gestor_filial');
    expect(papelPrincipal(['outro'])).toBeNull();
  });
});

describe('UsuariosService.garantir (JIT)', () => {
  it('traz os setores do gestor de filial (C4)', async () => {
    const { repo, servico } = montar();
    const primeiro = await servico.garantir(token('sub-g', ['gestor_filial']));
    expect(primeiro.departamentoIds).toEqual([]);
    repo.setores.set(primeiro.usuarioId!, ['7a000000-0000-4000-8000-0000000000d1']);
    const depois = await servico.garantir(token('sub-g', ['gestor_filial']));
    expect(depois.departamentoIds).toEqual(['7a000000-0000-4000-8000-0000000000d1']);
  });
  it('cria o usuário no primeiro acesso e audita', async () => {
    const { repo, auditoria, servico } = montar();
    const eu = await servico.garantir(token('sub-1', ['condutor', 'papel-estranho']));

    expect(eu).toMatchObject({ tipo: 'pessoa', logtoId: 'sub-1', papel: 'condutor' });
    expect(eu.papeis).toEqual(['condutor']);
    expect(repo.linhas).toHaveLength(1);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'usuario.criado' }),
    );
  });

  it('busca e-mail no Logto e vincula ao cadastro único', async () => {
    const { repo, servico } = montar({
      configurado: true,
      usuario: vi.fn().mockResolvedValue({
        id: 'sub-2',
        primaryEmail: 'joao@frota.local',
        primaryPhone: '+55 66 99999-0001',
        name: 'João',
        username: null,
      }),
    });
    repo.condutores.push({ id: 'c1', filialId: 'f1', telefone: '5566999990001' });

    const eu = await servico.garantir(token('sub-2'));
    expect(eu).toMatchObject({ email: 'joao@frota.local', condutorId: 'c1', filialId: 'f1' });
  });

  it('usa cache e registra acesso no máximo a cada 5 min', async () => {
    const { repo, servico } = montar();
    const t0 = new Date('2026-11-28T12:00:00Z');
    await servico.garantir(token('sub-3'), t0);
    await servico.garantir(token('sub-3'), new Date(t0.getTime() + 30_000));
    expect(repo.acessos).toBe(0);
    await servico.garantir(token('sub-3'), new Date(t0.getTime() + 6 * 60_000));
    expect(repo.acessos).toBe(1);
  });
});

describe('UsuariosService.sincronizarDoLogto', () => {
  it('sem M2M responde 503', async () => {
    const { servico } = montar();
    await expect(servico.sincronizarDoLogto('sub')).rejects.toThrow(/LOGTO_M2M_APP_ID/);
  });

  it('importa todos com papéis', async () => {
    const { repo, auditoria, servico } = montar({
      configurado: true,
      listarUsuarios: vi.fn().mockResolvedValue([
        { id: 'a', primaryEmail: 'a@x', primaryPhone: null, name: 'A', username: null },
        { id: 'b', primaryEmail: null, primaryPhone: null, name: null, username: 'bia' },
      ]),
      papeisDoUsuario: vi.fn(async (id: string) => (id === 'a' ? ['gestao_frota'] : [])),
    });

    expect(await servico.sincronizarDoLogto('admin')).toEqual({ sincronizados: 2 });
    expect(repo.linhas.map((u) => [u.logtoId, u.papel, u.nome])).toEqual([
      ['a', 'gestao_frota', 'A'],
      ['b', null, 'bia'],
    ]);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'usuarios.sincronizados', atorId: 'admin' }),
    );
  });
});

describe('UsuariosService.sincronizarUm', () => {
  it('sem M2M não faz nada', async () => {
    const { repo, servico } = montar();
    await servico.sincronizarUm('a');
    expect(repo.linhas).toHaveLength(0);
  });

  it('grava papéis e suspensão', async () => {
    const usuario = vi.fn().mockResolvedValue({
      id: 'sub-9',
      primaryEmail: null,
      primaryPhone: null,
      name: 'Nove',
      username: 'nove',
      isSuspended: true,
    });
    const papeisDoUsuario = vi.fn().mockResolvedValue(['diretoria']);
    const { repo, servico } = montar({ configurado: true, usuario, papeisDoUsuario });
    const t0 = new Date('2026-11-28T12:00:00Z');
    await servico.garantir(token('sub-9', ['condutor']), t0);

    await servico.sincronizarUm('sub-9', t0);
    expect(repo.linhas[0]).toMatchObject({ papel: 'diretoria', nome: 'Nove', ativo: false });
    // o próximo acesso (token sem papéis) enxerga o papel novo
    const eu = await servico.garantir(token('sub-9'), new Date(t0.getTime() + 1000));
    expect(eu.papel).toBe('diretoria');
  });

  it('papel legado do #127 (admin_ti, financeiro, prestador) não vira nível', async () => {
    const usuario = vi.fn().mockResolvedValue({
      id: 'sub-8',
      primaryEmail: null,
      primaryPhone: null,
      name: 'Oito',
      username: 'oito',
      isSuspended: false,
    });
    const papeisDoUsuario = vi.fn().mockResolvedValue(['admin_ti', 'financeiro', 'prestador']);
    const { repo, servico } = montar({ configurado: true, usuario, papeisDoUsuario });
    await servico.sincronizarUm('sub-8', new Date('2026-11-28T12:00:00Z'));
    expect(repo.linhas[0]).toMatchObject({ papel: null, papeisLogto: [] });
    expect(papelPrincipal(['admin_ti', 'condutor'])).toBe('condutor');
  });
});

describe('UsuariosService.whatsappEmUso', () => {
  it('procura com e sem o nono dígito, fora o próprio', async () => {
    const { repo, servico } = montar();
    await repo.salvarDoLogto({ logtoId: 'sub-a', telefone: '556699990001', papeisLogto: [] });
    expect(await servico.whatsappEmUso('+5566999990001')).toBe(true);
    expect(await servico.whatsappEmUso('+5566999990001', 'sub-a')).toBe(false);
    expect(await servico.whatsappEmUso('+5566999990002')).toBe(false);
  });
});
