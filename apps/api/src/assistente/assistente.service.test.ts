import { ForbiddenException, HttpException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AgenteChatFalso, AssistenteConversasRepositorioFalso } from '../__fixtures__/assistente';
import { configTeste } from '../__fixtures__/config';
import { AssinadorDelegado } from '../auth/token-delegado';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import { AgenteErro } from '../lib/agente.client';
import { AssistenteService, MSG_LIMITE, donoDaConversa } from './assistente.service';

const ANA: Autenticado = {
  tipo: 'pessoa',
  usuarioId: '00000000-0000-4000-8000-000000000001',
  logtoId: 'sub-ana',
  nome: 'Ana',
  email: null,
  trocarSenha: false,
  papel: 'gestor_filial',
  papeis: ['gestor_filial'],
  escopos: ['painel:ler'],
  condutorId: null,
  filialId: '00000000-0000-4000-8000-0000000000f1',
  departamentoIds: ['00000000-0000-4000-8000-0000000000d1'],
};

function montar() {
  const repo = new AssistenteConversasRepositorioFalso();
  const agente = new AgenteChatFalso();
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const config = configTeste();
  const s = new AssistenteService(repo, agente, auditoria as unknown as AuditoriaService, config);
  return { s, repo, agente, auditoria, assinador: new AssinadorDelegado(config.API_SERVICE_TOKEN) };
}

describe('donoDaConversa', () => {
  it('pessoa com papel de gestão; o resto é 403', () => {
    expect(donoDaConversa(ANA)).toBe(ANA.usuarioId);
    for (const quem of [
      SERVICO,
      { ...ANA, papeis: ['condutor'] },
      { ...ANA, usuarioId: null },
      { ...ANA, logtoId: null },
      { ...ANA, delegado: true },
    ]) {
      expect(() => donoDaConversa(quem)).toThrow(ForbiddenException);
    }
  });
});

describe('AssistenteService', () => {
  it('turno novo: título da 1ª pergunta e token delegado com o C4 da sessão', async () => {
    const { s, repo, assinador } = montar();
    const turno = await s.iniciarTurno({ mensagem: 'quanto de diesel?' }, ANA);
    expect(turno.nova).toBe(true);
    expect(repo.linhas[0]).toMatchObject({ usuarioId: ANA.usuarioId, titulo: 'quanto de diesel?' });
    expect(turno.corpo).toEqual({ conversaId: turno.conversa.id, mensagem: 'quanto de diesel?' });
    expect(await assinador.verificar(turno.token)).toMatchObject({
      usuarioId: ANA.usuarioId,
      filialId: ANA.filialId,
      departamentoIds: ANA.departamentoIds,
      escopos: ANA.escopos,
      delegado: true,
    });
  });

  it('conversa existente é tocada; a de outro dono é 404', async () => {
    const { s, repo } = montar();
    const c = await repo.criar(ANA.usuarioId!, 'x');
    const antes = c.atualizadoEm.getTime();
    const turno = await s.iniciarTurno({ conversaId: c.id, mensagem: 'e agora?' }, ANA);
    expect(turno.nova).toBe(false);
    expect(turno.conversa.atualizadoEm.getTime()).toBeGreaterThan(antes);
    const outro = await repo.criar('00000000-0000-4000-8000-000000000099', 'y');
    await expect(s.iniciarTurno({ conversaId: outro.id, mensagem: 'oi' }, ANA)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('limite por pessoa numa janela de 10 minutos', async () => {
    const { s } = montar();
    const t0 = Date.parse('2026-11-28T12:00:00Z');
    for (let i = 0; i < 20; i++) await s.iniciarTurno({ mensagem: `p${i}` }, ANA, t0 + i);
    const erro = await s.iniciarTurno({ mensagem: 'mais' }, ANA, t0 + 100).catch((e) => e);
    expect(erro).toBeInstanceOf(HttpException);
    expect(erro.getStatus()).toBe(429);
    expect(erro.message).toBe(MSG_LIMITE);
    // passada a janela, volta a perguntar
    await expect(
      s.iniciarTurno({ mensagem: 'depois' }, ANA, t0 + 10 * 60_000 + 1),
    ).resolves.toBeTruthy();
  });

  it('abrir: erro do agente vira status e apaga a conversa nova', async () => {
    const { s, repo, agente } = montar();
    const turno = await s.iniciarTurno({ mensagem: 'oi' }, ANA);
    agente.erro = new AgenteErro(503, 'O assistente está indisponível agora.');
    const erro = await s.abrir(turno, new AbortController().signal).catch((e) => e);
    expect(erro).toBeInstanceOf(HttpException);
    expect(erro.getStatus()).toBe(503);
    expect(repo.linhas).toEqual([]);
  });

  it('abrir: erro que não é do agente sobe igual', async () => {
    const { s, agente } = montar();
    const turno = await s.iniciarTurno({ mensagem: 'oi' }, ANA);
    agente.abrirTurno = async () => {
      throw new TypeError('bug');
    };
    await expect(s.abrir(turno, new AbortController().signal)).rejects.toThrow(TypeError);
  });

  it('concluir audita sem texto', async () => {
    const { s, auditoria } = montar();
    const turno = await s.iniciarTurno({ mensagem: 'meu segredo' }, ANA, 1000);
    await s.concluir(turno, { status: 'interrupted', ferramentas: ['aprovar_checklists'] }, 1500);
    const evento = auditoria.registrar.mock.calls.at(-1)![0];
    expect(evento).toMatchObject({
      acao: 'assistente.pergunta',
      dados: {
        canal: 'web',
        retomada: false,
        tamanho: 11,
        ferramentas: ['aprovar_checklists'],
        status: 'interrupted',
        duracaoMs: 500,
      },
    });
    expect(JSON.stringify(auditoria.registrar.mock.calls)).not.toContain('segredo');
  });

  it('conversa: falas do agente na conversa própria', async () => {
    const { s, repo, agente } = montar();
    const c = await repo.criar(ANA.usuarioId!, 'x');
    agente.historicoResposta = {
      conversa_id: c.id,
      mensagens: [{ id: 'h', papel: 'usuario', texto: 'oi' }],
      pendente: null,
    };
    expect(await s.conversa(c.id, ANA)).toMatchObject({
      id: c.id,
      mensagens: [{ papel: 'usuario', texto: 'oi' }],
      pendente: null,
    });
    await expect(s.conversa('00000000-0000-4000-a000-000000000999', ANA)).rejects.toThrow(
      NotFoundException,
    );
  });
});
