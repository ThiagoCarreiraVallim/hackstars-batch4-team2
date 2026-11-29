import { describe, expect, it, vi } from 'vitest';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import { AgenteIdentidadeRepositorioFalso, IDS } from './__fixtures__/identidade';
import { AgenteIdentidadeService, exigirServico, primeiroNome } from './agente-identidade.service';

function montar() {
  const repo = new AgenteIdentidadeRepositorioFalso();
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const servico = new AgenteIdentidadeService(repo, auditoria as unknown as AuditoriaService);
  return { repo, auditoria, servico };
}

describe('AgenteIdentidadeService.identidade', () => {
  it('usuário sem cadastro de condutor (diretoria), com ou sem o nono dígito', async () => {
    const { servico } = montar();
    const esperado = {
      tipo: 'usuario',
      usuarioId: IDS.diretora,
      condutorId: null,
      papeis: ['diretoria'],
      nomeCurto: 'Helena',
      consentimento: false,
    };
    expect(await servico.identidade('+5566999990090')).toEqual(esperado);
    expect(await servico.identidade('+556699990090')).toEqual(esperado);
  });

  it('só condutor: papel do cadastro e sem consentimento', async () => {
    const { servico } = montar();
    expect(await servico.identidade('+5566999990001')).toEqual({
      tipo: 'condutor',
      usuarioId: null,
      condutorId: IDS.condutorJoao,
      papeis: ['condutor'],
      nomeCurto: 'João',
      consentimento: false,
    });
  });

  it('os dois: achada pelo telefone do cadastro, liga o usuário por condutor_id', async () => {
    const { servico } = montar();
    expect(await servico.identidade('+5566999990004')).toEqual({
      tipo: 'usuario',
      usuarioId: IDS.gestora,
      condutorId: IDS.condutorGestora,
      papeis: ['gestor_filial'],
      nomeCurto: 'Ana',
      consentimento: true,
    });
  });

  it('os dois: achado pelo telefone do usuário, completa com o cadastro ligado', async () => {
    const { repo, servico } = montar();
    repo.usuarios[0]!.condutorId = IDS.condutorJoao;
    expect(await servico.identidade('+5566999990090')).toMatchObject({
      tipo: 'usuario',
      usuarioId: IDS.diretora,
      condutorId: IDS.condutorJoao,
    });
  });

  it('desconhecido, suspenso e número repetido entre dois usuários', async () => {
    const { repo, servico } = montar();
    const desconhecido = {
      tipo: 'desconhecido',
      usuarioId: null,
      condutorId: null,
      papeis: [],
      nomeCurto: null,
      consentimento: false,
    };
    expect(await servico.identidade('+5566900000000')).toEqual(desconhecido);
    expect(await servico.identidade('+5566999990091')).toEqual(desconhecido);
    repo.usuarios[1]!.telefone = '5566999990090';
    expect(await servico.identidade('+5566999990090')).toEqual(desconhecido);
  });
});

describe('AgenteIdentidadeService.consentimento', () => {
  it('SIM grava e SAIR revoga, auditando com o usuário como ator', async () => {
    const { repo, auditoria, servico } = montar();
    const agora = new Date('2026-11-28T12:00:00Z');
    expect(await servico.consentimento({ usuarioId: IDS.diretora, aceito: true }, agora)).toEqual({
      usuarioId: IDS.diretora,
      consentimento: true,
      consentimentoEm: agora,
    });
    expect(repo.usuarios[0]!.consentimentoEm).toEqual(agora);
    expect(await servico.identidade('+5566999990090')).toMatchObject({ consentimento: true });
    expect(auditoria.registrar).toHaveBeenLastCalledWith({
      atorId: 'sub-diretora',
      acao: 'usuario.agente_consentimento_dado',
      entidade: 'usuario',
      entidadeId: IDS.diretora,
      dados: { canal: 'whatsapp', antes: false },
    });

    await servico.consentimento({ usuarioId: IDS.diretora, aceito: false }, agora);
    expect(repo.usuarios[0]!.consentimentoEm).toBeNull();
    expect(await servico.identidade('+5566999990090')).toMatchObject({ consentimento: false });
    expect(auditoria.registrar).toHaveBeenLastCalledWith(
      expect.objectContaining({
        acao: 'usuario.agente_consentimento_revogado',
        dados: { canal: 'whatsapp', antes: true },
      }),
    );
  });

  it('usuário inativo ou inexistente: 404 sem gravar', async () => {
    const { auditoria, servico } = montar();
    await expect(
      servico.consentimento({ usuarioId: IDS.suspenso, aceito: true }),
    ).rejects.toMatchObject({ status: 404 });
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });
});

describe('AgenteIdentidadeService.registrarPergunta', () => {
  it('audita tamanho e ferramentas, sem texto', async () => {
    const { auditoria, servico } = montar();
    await servico.registrarPergunta({
      usuarioId: IDS.gestora,
      tamanho: 42,
      ferramentas: ['gastos_mes'],
      canal: 'whatsapp',
    });
    expect(auditoria.registrar).toHaveBeenCalledWith({
      atorId: 'sub-gestora',
      acao: 'agente.pergunta',
      entidade: 'usuario',
      entidadeId: IDS.gestora,
      dados: { canal: 'whatsapp', tamanho: 42, ferramentas: ['gastos_mes'] },
    });
    await expect(
      servico.registrarPergunta({
        usuarioId: IDS.suspenso,
        tamanho: 1,
        ferramentas: [],
        canal: 'whatsapp',
      }),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe('auxiliares', () => {
  it('exigirServico recusa sessão de pessoa', () => {
    expect(() => exigirServico(SERVICO)).not.toThrow();
    const pessoa: Autenticado = { ...SERVICO, tipo: 'pessoa', logtoId: 'x' };
    expect(() => exigirServico(pessoa)).toThrow(/exclusiva do agente/);
  });

  it('primeiroNome', () => {
    expect(primeiroNome('  Ana  Souza ')).toBe('Ana');
    expect(primeiroNome('')).toBeNull();
    expect(primeiroNome(null)).toBeNull();
  });
});
