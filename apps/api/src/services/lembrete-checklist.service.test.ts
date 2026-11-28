import { describe, expect, it, vi } from 'vitest';
import { AgenteErro } from '../lib/agente.client';
import type { CondutorPendente } from '../repositories/checklist-pendente.repository';
import { LembreteChecklistService, inicioDaSemana } from './lembrete-checklist.service';

const pendentes: CondutorPendente[] = [
  { telefone: '5566999990001', placa: 'RQX1A23', ultimoChecklistEm: null },
  { telefone: '5566999990002', placa: 'SBR2C34', ultimoChecklistEm: null },
];

function montar(lista = pendentes) {
  const repo = { listarSemChecklistNaSemana: vi.fn().mockResolvedValue(lista) };
  const agente = {
    enviarLembretesChecklist: vi.fn().mockResolvedValue({ aceitos: 2, ignorados: 0 }),
  };
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const log = { error: vi.fn() };
  const service = new LembreteChecklistService(repo, agente, auditoria, log);
  return { service, repo, agente, auditoria, log };
}

// sábado, 28/11/2026, 09:00 em Cuiabá
const AGORA = new Date('2026-11-28T13:00:00Z');

describe('inicioDaSemana', () => {
  it.each([
    ['2026-11-28T13:00:00Z', '2026-11-23'], // sábado
    ['2026-11-30T03:59:59Z', '2026-11-23'], // domingo 23:59:59 em Cuiabá
    ['2026-11-30T04:00:00Z', '2026-11-30'], // segunda 00:00 em Cuiabá
    ['2026-11-30T02:00:00Z', '2026-11-23'], // segunda em UTC, ainda domingo em Cuiabá
    ['2026-12-02T12:00:00Z', '2026-11-30'], // quarta, vira o mês
  ])('%s → %s', (agora, esperado) => {
    expect(inicioDaSemana(new Date(agora))).toBe(esperado);
  });
});

describe('lembrete-checklist.service', () => {
  it('cobra os pendentes da semana e audita só as contagens', async () => {
    const { service, repo, agente, auditoria } = montar();
    const r = await service.executar(AGORA);
    expect(r).toEqual({ semanaInicio: '2026-11-23', pendentes: 2, aceitos: 2, ignorados: 0 });
    expect(repo.listarSemChecklistNaSemana).toHaveBeenCalledWith(new Date('2026-11-23T04:00:00Z'));
    expect(agente.enviarLembretesChecklist).toHaveBeenCalledWith('2026-11-23', pendentes);
    expect(auditoria.registrar).toHaveBeenCalledWith({
      atorId: 'sistema',
      acao: 'checklist.lembrete_disparado',
      entidade: 'checklist',
      entidadeId: '2026-11-23',
      origem: 'sistema',
      dados: { pendentes: 2, aceitos: 2, ignorados: 0 },
    });
    expect(JSON.stringify(auditoria.registrar.mock.calls)).not.toContain('5566');
  });

  it('sem pendentes não chama o agente', async () => {
    const { service, agente, auditoria } = montar([]);
    const r = await service.executar(AGORA);
    expect(r).toMatchObject({ pendentes: 0, aceitos: 0, ignorados: 0 });
    expect(agente.enviarLembretesChecklist).not.toHaveBeenCalled();
    expect(auditoria.registrar).toHaveBeenCalledOnce();
  });

  it('erro do agente sobe e não audita', async () => {
    const { service, agente, auditoria } = montar();
    agente.enviarLembretesChecklist.mockRejectedValue(new AgenteErro(502, 'Agente indisponível'));
    await expect(service.executar(AGORA)).rejects.toMatchObject({ status: 502 });
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });

  it('falha na auditoria vai para o log e não derruba o job', async () => {
    const { service, auditoria, log } = montar();
    auditoria.registrar.mockRejectedValue(new TypeError('db fora'));
    await expect(service.executar(AGORA)).resolves.toMatchObject({ aceitos: 2 });
    expect(log.error).toHaveBeenCalledWith(expect.stringContaining('audit_log'), 'TypeError');
  });

  it('usa a data atual por padrão', async () => {
    const { service } = montar([]);
    const r = await service.executar();
    expect(r.semanaInicio).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
