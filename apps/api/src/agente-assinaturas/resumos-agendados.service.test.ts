// Tick dos resumos (#104) com relógio fixo: idempotente por período e só para quem pode.
import { describe, expect, it, vi } from 'vitest';
import { configTeste } from '../__fixtures__/config';
import type { AuditoriaService } from '../core/auditoria.service';
import { AgenteErro } from '../lib/agente.client';
import { AgenteAssinaturasRepositorioFalso } from './__fixtures__/assinaturas';
import {
  LOTE_RESUMOS,
  ResumosAgendadosService,
  criarAgenteResumos,
  opcoesResumos,
  telefoneE164,
} from './resumos-agendados.service';

/** Hora de Cuiabá (UTC-4). 2026-11-23 é segunda. */
const mt = (iso: string) => new Date(`${iso}-04:00`);
const SEGUNDA_8H = mt('2026-11-23T08:00:30');

function montar({ configurado = true, intervalo = 0 } = {}) {
  const repo = new AgenteAssinaturasRepositorioFalso()
    .usuario('u-ana', { papeis: ['gestor_filial'], telefoneNumero: '5566999990004' })
    .usuario('u-helena', { papeis: ['diretoria'], telefoneNumero: '5566999990090' });
  const agente = {
    configurado,
    enviarResumos: vi.fn().mockResolvedValue({ aceitos: 1, ignorados: 0 }),
  };
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const service = new ResumosAgendadosService(
    repo,
    auditoria as unknown as AuditoriaService,
    agente,
    { tickIntervaloS: intervalo },
  );
  return { repo, agente, auditoria, service };
}

const assinarSemanal = (repo: AgenteAssinaturasRepositorioFalso, usuario = 'u-ana') =>
  repo.salvar(usuario, [{ tipo: 'semanal_filial', ativo: true, horario: '08:00', dia: 1 }]);

describe('ResumosAgendadosService.tick', () => {
  it('na hora marcada manda um item por assinatura, com período e id do evento', async () => {
    const { repo, agente, auditoria, service } = montar();
    await assinarSemanal(repo);
    expect(await service.tick(SEGUNDA_8H)).toEqual({ enviados: 1, falhas: 0 });
    expect(agente.enviarResumos).toHaveBeenCalledWith([
      {
        idEvento: 'resumo:semanal_filial:u-ana:2026-11-23',
        tipo: 'semanal_filial',
        usuarioId: 'u-ana',
        telefone: '+5566999990004',
        periodo: { de: '2026-11-16', ate: '2026-11-22' },
        anterior: { de: '2026-11-09', ate: '2026-11-15' },
      },
    ]);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        atorId: 'sistema',
        acao: 'agente_assinatura.resumo_enviado',
        entidadeId: 'u-ana',
        dados: {
          tipo: 'semanal_filial',
          periodo: { de: '2026-11-16', ate: '2026-11-22' },
          idEvento: 'resumo:semanal_filial:u-ana:2026-11-23',
        },
      }),
    );
    expect(repo.linhas[0]!.ultimoEnvioEm).toEqual(SEGUNDA_8H);
  });

  it('idempotente: os ticks seguintes do mesmo período não reenviam', async () => {
    const { repo, agente, service } = montar();
    await assinarSemanal(repo);
    await service.tick(SEGUNDA_8H);
    for (const hora of ['08:01:30', '09:00:00', '10:59:00']) {
      expect(await service.tick(mt(`2026-11-23T${hora}`))).toEqual({ enviados: 0, falhas: 0 });
    }
    expect(agente.enviarResumos).toHaveBeenCalledTimes(1);
    // na segunda seguinte sai de novo
    await service.tick(mt('2026-11-30T08:00:00'));
    expect(agente.enviarResumos).toHaveBeenCalledTimes(2);
    expect(agente.enviarResumos.mock.calls[1]![0][0].idEvento).toBe(
      'resumo:semanal_filial:u-ana:2026-11-30',
    );
  });

  it('dois ticks ao mesmo tempo (dois processos): só um reserva', async () => {
    const { repo, agente, service } = montar();
    const outro = montar();
    await assinarSemanal(repo);
    const segundo = new ResumosAgendadosService(
      repo,
      outro.auditoria as unknown as AuditoriaService,
      outro.agente,
      { tickIntervaloS: 0 },
    );
    const [a, b] = await Promise.all([service.tick(SEGUNDA_8H), segundo.tick(SEGUNDA_8H)]);
    expect((a?.enviados ?? 0) + (b?.enviados ?? 0)).toBe(1);
    expect(
      agente.enviarResumos.mock.calls.length + outro.agente.enviarResumos.mock.calls.length,
    ).toBe(1);
    expect(repo.reservas).toBe(1);
  });

  it('antes da hora, fora da janela e desligado: nada sai', async () => {
    const { repo, agente, service } = montar();
    await assinarSemanal(repo);
    await service.tick(mt('2026-11-23T07:59:00'));
    await service.tick(mt('2026-11-25T10:00:00')); // quarta: passou a janela
    await repo.salvar('u-ana', [
      { tipo: 'semanal_filial', ativo: false, horario: '08:00', dia: 1 },
    ]);
    await service.tick(SEGUNDA_8H);
    expect(agente.enviarResumos).not.toHaveBeenCalled();
  });

  it('sem consentimento, sem telefone válido ou sem o papel: não sai', async () => {
    const { repo, agente, service } = montar();
    await assinarSemanal(repo);
    await assinarSemanal(repo, 'u-helena'); // diretoria não assina o semanal da filial
    repo.usuarios.get('u-ana')!.consentimento = false;
    await service.tick(SEGUNDA_8H);
    repo.usuarios.get('u-ana')!.consentimento = true;
    repo.usuarios.get('u-ana')!.telefoneNumero = '123';
    await service.tick(SEGUNDA_8H);
    expect(agente.enviarResumos).not.toHaveBeenCalled();
  });

  it('agente fora do ar: desfaz a reserva e o próximo tick tenta de novo', async () => {
    const { repo, agente, auditoria, service } = montar();
    await assinarSemanal(repo);
    agente.enviarResumos.mockRejectedValueOnce(new AgenteErro(502, 'Agente indisponível'));
    expect(await service.tick(SEGUNDA_8H)).toEqual({ enviados: 0, falhas: 1 });
    expect(repo.linhas[0]!.ultimoEnvioEm).toBeNull();
    expect(repo.desfeitas).toBe(1);
    expect(auditoria.registrar).not.toHaveBeenCalled();
    agente.enviarResumos.mockRejectedValueOnce(new TypeError('x'));
    expect(await service.tick(mt('2026-11-23T08:01:30'))).toEqual({ enviados: 0, falhas: 1 });
    expect(await service.tick(mt('2026-11-23T08:02:30'))).toEqual({ enviados: 1, falhas: 0 });
  });

  it('manda em lotes', async () => {
    const { repo, agente, service } = montar();
    for (let i = 0; i < LOTE_RESUMOS + 1; i++) {
      repo.usuario(`u-${i}`, { papeis: ['gestao_frota'] });
      await repo.salvar(`u-${i}`, [
        { tipo: 'diario_bloqueios', ativo: true, horario: '07:00', dia: null },
      ]);
    }
    expect(await service.tick(mt('2026-11-23T07:00:00'))).toEqual({
      enviados: LOTE_RESUMOS + 1,
      falhas: 0,
    });
    expect(agente.enviarResumos).toHaveBeenCalledTimes(2);
  });

  it('agente sem token: não faz nada; tick em andamento: o segundo sai', async () => {
    const semToken = montar({ configurado: false });
    await assinarSemanal(semToken.repo);
    expect(await semToken.service.tick(SEGUNDA_8H)).toBeNull();
    expect(semToken.repo.reservas).toBe(0);

    const { repo, agente, service } = montar();
    await assinarSemanal(repo);
    let soltar!: () => void;
    agente.enviarResumos.mockReturnValueOnce(
      new Promise((r) => (soltar = () => r({ aceitos: 1, ignorados: 0 }))),
    );
    const primeiro = service.tick(SEGUNDA_8H);
    await vi.waitFor(() => expect(agente.enviarResumos).toHaveBeenCalled());
    expect(await service.tick(SEGUNDA_8H)).toBeNull();
    soltar();
    expect(await primeiro).toEqual({ enviados: 1, falhas: 0 });
  });
});

describe('timer e opções', () => {
  it('liga o setInterval só com intervalo > 0 e desliga no destroy', () => {
    vi.useFakeTimers();
    try {
      const desligado = montar();
      desligado.service.onApplicationBootstrap();
      const { service } = montar({ intervalo: 60 });
      const tick = vi.spyOn(service, 'tick').mockRejectedValue(new Error('x'));
      service.onApplicationBootstrap();
      vi.advanceTimersByTime(60_000);
      expect(tick).toHaveBeenCalledTimes(1);
      service.onModuleDestroy();
      vi.advanceTimersByTime(120_000);
      expect(tick).toHaveBeenCalledTimes(1);
      desligado.service.onModuleDestroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('RESUMOS_TICK_INTERVALO_S vazio herda o do checklist', () => {
    expect(opcoesResumos(configTeste({ CHECKLIST_TICK_INTERVALO_S: '60' }))).toEqual({
      tickIntervaloS: 60,
    });
    expect(
      opcoesResumos(
        configTeste({ CHECKLIST_TICK_INTERVALO_S: '60', RESUMOS_TICK_INTERVALO_S: '0' }),
      ),
    ).toEqual({ tickIntervaloS: 0 });
    expect(criarAgenteResumos(configTeste()).configurado).toBe(false);
  });

  it('telefone em E.164', () => {
    expect(telefoneE164('5566999990004')).toBe('+5566999990004');
    expect(telefoneE164('+55 (66) 99999-0004')).toBe('+5566999990004');
    expect(telefoneE164('123')).toBeNull();
  });
});
