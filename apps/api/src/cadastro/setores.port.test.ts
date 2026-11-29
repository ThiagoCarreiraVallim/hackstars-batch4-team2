import { describe, expect, it, vi } from 'vitest';
import type { AuditoriaService } from '../core/auditoria.service';
import { SetoresDoGestorAuditoria } from './setores.port';

describe('SetoresDoGestorAuditoria (provisório até a C4)', () => {
  it('registra os setores escolhidos no audit_log', async () => {
    const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
    const porta = new SetoresDoGestorAuditoria(auditoria as unknown as AuditoriaService);
    await porta.definir('c1', ['s1', 's2'], 'logto-ana');
    expect(auditoria.registrar).toHaveBeenCalledWith({
      atorId: 'logto-ana',
      acao: 'gestor.setores_definidos',
      entidade: 'condutor',
      entidadeId: 'c1',
      dados: { setorIds: ['s1', 's2'] },
    });
  });
});
