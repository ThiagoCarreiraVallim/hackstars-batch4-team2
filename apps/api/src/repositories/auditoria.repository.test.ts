import { describe, expect, it, vi } from 'vitest';
import { AuditoriaRepository } from './auditoria.repository';

describe('AuditoriaRepository', () => {
  it('insere no audit_log com origem "api"', async () => {
    const create = vi.fn().mockResolvedValue({});
    const repo = new AuditoriaRepository({ audit_log: { create } } as never);
    await repo.registrar({
      atorId: 'sub1',
      acao: 'usuario.criado',
      entidade: 'usuario',
      entidadeId: 'u1',
      dados: { a: 1 },
    });
    expect(create).toHaveBeenCalledWith({
      data: {
        ator_id: 'sub1',
        acao: 'usuario.criado',
        entidade: 'usuario',
        entidade_id: 'u1',
        origem: 'api',
        dados: { a: 1 },
      },
    });
  });
  it('aceita registro sem dados', async () => {
    const create = vi.fn().mockResolvedValue({});
    await new AuditoriaRepository({ audit_log: { create } } as never).registrar({
      atorId: 's',
      acao: 'a.b',
      entidade: 'e',
      entidadeId: '1',
    });
    expect(create.mock.calls[0]![0].data.dados).toBeUndefined();
  });
});
