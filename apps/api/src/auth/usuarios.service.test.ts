import type { VerifiedToken } from '@frota/auth';
import { ROLES } from '@frota/auth';
import { PAPEIS } from '@frota/domain';
import { describe, expect, it, vi } from 'vitest';
import { UsuariosRepositorioFalso } from '../__fixtures__/usuarios';
import type { AuditoriaService } from '../core/auditoria.service';
import type { LogtoManagement } from './logto-management';
import {
  UsuariosService,
  papeisConhecidos,
  papeisVencidos,
  papelPrincipal,
} from './usuarios.service';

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

describe('papeisVencidos', () => {
  const agora = new Date('2026-11-28T12:00:00Z');
  const ha = (min: number) => new Date(agora.getTime() - min * 60_000);
  it('nunca sincronizado, vazio há 5 min ou cheio há 1 h', () => {
    expect(papeisVencidos({ papeisLogto: ['condutor'], sincronizadoEm: null }, agora)).toBe(true);
    expect(papeisVencidos({ papeisLogto: [], sincronizadoEm: ha(4) }, agora)).toBe(false);
    expect(papeisVencidos({ papeisLogto: [], sincronizadoEm: ha(6) }, agora)).toBe(true);
    expect(papeisVencidos({ papeisLogto: ['condutor'], sincronizadoEm: ha(59) }, agora)).toBe(
      false,
    );
    expect(papeisVencidos({ papeisLogto: ['condutor'], sincronizadoEm: ha(61) }, agora)).toBe(true);
  });

  it('papeisConhecidos descarta o que o sistema não conhece', () => {
    expect(papeisConhecidos(['diretoria', 'x'])).toEqual(['diretoria']);
  });
});

describe('UsuariosService: papéis vindos do Logto (#126)', () => {
  const t0 = new Date('2026-11-28T12:00:00Z');
  const depois = (min: number) => new Date(t0.getTime() + min * 60_000);
  const papeisAuditados = (auditoria: { registrar: ReturnType<typeof vi.fn> }) =>
    auditoria.registrar.mock.calls
      .map(([e]) => e as { acao: string; dados: unknown; atorId: string })
      .filter((e) => e.acao === 'usuario.papeis_alterados');

  it('token sem roles: busca os papéis no Logto e grava no primeiro acesso', async () => {
    const papeisDoUsuario = vi.fn().mockResolvedValue(['gestor_filial', 'condutor', 'outro']);
    const { repo, auditoria, servico } = montar({
      configurado: true,
      usuario: vi.fn().mockRejectedValue(new Error('fora')),
      papeisDoUsuario,
    });

    const eu = await servico.garantir(token('sub-gf'), t0);
    expect(papeisDoUsuario).toHaveBeenCalledWith('sub-gf');
    expect(eu).toMatchObject({ papel: 'gestor_filial', papeis: ['gestor_filial', 'condutor'] });
    expect(repo.linhas[0]).toMatchObject({
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial', 'condutor'],
      sincronizadoEm: t0,
    });
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'usuario.criado',
        dados: expect.objectContaining({ papeisDe: 'logto' }),
      }),
    );
  });

  it('Logto fora no primeiro acesso: usa os papéis do token e tenta de novo depois', async () => {
    const papeisDoUsuario = vi.fn().mockRejectedValueOnce(new Error('502'));
    papeisDoUsuario.mockResolvedValue(['diretoria']);
    const { repo, servico } = montar({
      configurado: true,
      usuario: vi.fn().mockResolvedValue(null),
      papeisDoUsuario,
    });

    expect((await servico.garantir(token('sub-d', ['condutor']), t0)).papel).toBe('condutor');
    expect(repo.linhas[0]).toMatchObject({ papeisLogto: ['condutor'], sincronizadoEm: null });
    // cache vencido: sem sincronização anterior, relê já no próximo acesso
    const eu = await servico.garantir(token('sub-d'), depois(2));
    expect(eu.papel).toBe('diretoria');
    expect(repo.linhas[0]).toMatchObject({ papel: 'diretoria', sincronizadoEm: depois(2) });
  });

  it('Logto indisponível não apaga papéis existentes', async () => {
    const papeisDoUsuario = vi.fn().mockRejectedValue(new Error('Logto indisponível.'));
    const { repo, auditoria, servico } = montar({ configurado: true, papeisDoUsuario });
    await repo.salvarDoLogto({
      logtoId: 'sub-x',
      papel: 'gestao_frota',
      papeisLogto: ['gestao_frota'],
      sincronizadoEm: depois(-120),
    });

    const eu = await servico.garantir(token('sub-x'), t0);
    expect(papeisDoUsuario).toHaveBeenCalled();
    expect(eu.papel).toBe('gestao_frota');
    expect(repo.linhas[0]).toMatchObject({
      papel: 'gestao_frota',
      papeisLogto: ['gestao_frota'],
      sincronizadoEm: depois(-120),
    });
    expect(papeisAuditados(auditoria)).toEqual([]);
    expect(await servico.ressincronizarPapeis('sub-x', t0)).toBeNull();
  });

  it('Logto que não responde: segue com o que tem depois do prazo', async () => {
    vi.useFakeTimers();
    try {
      const { repo, servico } = montar({
        configurado: true,
        papeisDoUsuario: vi.fn(() => new Promise<string[]>(() => {})),
      });
      await repo.salvarDoLogto({ logtoId: 'sub-l', papel: 'condutor', papeisLogto: ['condutor'] });
      const pendente = servico.garantir(token('sub-l'), t0);
      await vi.advanceTimersByTimeAsync(3_000);
      expect((await pendente).papel).toBe('condutor');
    } finally {
      vi.useRealTimers();
    }
  });

  it('papel mudou no Logto: atualiza e audita; sem mudança, não audita', async () => {
    const papeisDoUsuario = vi.fn().mockResolvedValue(['diretoria']);
    const { repo, auditoria, servico } = montar({ configurado: true, papeisDoUsuario });
    await repo.salvarDoLogto({
      logtoId: 'sub-m',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      sincronizadoEm: t0,
    });

    // dentro de 1 h não chama o Logto
    await servico.garantir(token('sub-m'), depois(30));
    expect(papeisDoUsuario).not.toHaveBeenCalled();

    const eu = await servico.garantir(token('sub-m'), depois(61));
    expect(eu.papel).toBe('diretoria');
    expect(repo.linhas[0]).toMatchObject({ papel: 'diretoria', papeisLogto: ['diretoria'] });
    expect(papeisAuditados(auditoria)).toEqual([
      expect.objectContaining({
        atorId: 'sistema',
        dados: {
          antes: { papel: 'gestor_filial', papeis: ['gestor_filial'] },
          depois: { papel: 'diretoria', papeis: ['diretoria'] },
        },
      }),
    ]);

    await servico.ressincronizarPapeis('sub-m', depois(200));
    expect(repo.linhas[0]!.sincronizadoEm).toEqual(depois(200));
    expect(papeisAuditados(auditoria)).toHaveLength(1);
  });

  it('ressincronizarPapeis ignora quem ainda não está em usuarios', async () => {
    const papeisDoUsuario = vi.fn();
    const { servico } = montar({ configurado: true, papeisDoUsuario });
    expect(await servico.ressincronizarPapeis('ninguem')).toBeNull();
    expect(papeisDoUsuario).not.toHaveBeenCalled();
  });
});

describe('UsuariosService.corrigirPapeisVazios (usuarios:sincronizar-papeis)', () => {
  const papeisNoLogto: Record<string, string[]> = { a: ['gestor_filial'], b: [], d: ['diretoria'] };
  async function preparar() {
    const m = montar({
      configurado: true,
      papeisDoUsuario: vi.fn(async (id: string) => {
        if (id === 'c') throw new Error('502');
        return papeisNoLogto[id]!;
      }),
    });
    for (const logtoId of ['a', 'b', 'c']) {
      await m.repo.salvarDoLogto({ logtoId, nome: logtoId.toUpperCase(), papeisLogto: [] });
    }
    await m.repo.salvarDoLogto({ logtoId: 'd', papel: 'diretoria', papeisLogto: ['diretoria'] });
    await m.repo.salvarDoLogto({ logtoId: 'e', papeisLogto: [], ativo: false });
    return m;
  }

  it('sem M2M responde 503', async () => {
    const { servico } = montar();
    await expect(servico.corrigirPapeisVazios({ aplicar: false })).rejects.toThrow(
      /LOGTO_M2M_APP_ID/,
    );
  });

  it('dry-run lista sem gravar', async () => {
    const { repo, auditoria, servico } = await preparar();
    const r = await servico.corrigirPapeisVazios({ aplicar: false });
    expect(r).toEqual({
      aplicado: false,
      itens: [
        { logtoId: 'a', nome: 'A', papeis: ['gestor_filial'], situacao: 'a_corrigir' },
        { logtoId: 'b', nome: 'B', papeis: [], situacao: 'sem_papel_no_logto' },
        { logtoId: 'c', nome: 'C', papeis: [], situacao: 'falhou' },
      ],
    });
    expect(repo.linhas.find((u) => u.logtoId === 'a')!.papeisLogto).toEqual([]);
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });

  it('--aplicar grava e audita só quem tem papel no Logto', async () => {
    const { repo, auditoria, servico } = await preparar();
    const agora = new Date('2026-11-28T12:00:00Z');
    const r = await servico.corrigirPapeisVazios({ aplicar: true, ator: 'cli', agora });
    expect(r.itens.map((i) => i.situacao)).toEqual(['corrigido', 'sem_papel_no_logto', 'falhou']);
    expect(repo.linhas.find((u) => u.logtoId === 'a')).toMatchObject({
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      sincronizadoEm: agora,
    });
    expect(repo.linhas.find((u) => u.logtoId === 'c')!.papeisLogto).toEqual([]);
    expect(auditoria.registrar).toHaveBeenCalledTimes(1);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'usuario.papeis_alterados', atorId: 'cli' }),
    );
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
