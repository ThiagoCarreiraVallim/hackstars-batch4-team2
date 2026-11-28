import { auditLog, type Db } from '@frota/db';
import { describe, expect, it, vi } from 'vitest';
import { AuditoriaService } from './auditoria.service';

describe('AuditoriaService', () => {
  it('insere no audit_log com origem api por padrão', async () => {
    const values = vi.fn().mockResolvedValue(undefined);
    const insert = vi.fn(() => ({ values }));
    const servico = new AuditoriaService({ insert } as unknown as Db);

    await servico.registrar({
      atorId: 'sub-1',
      acao: 'veiculo.criado',
      entidade: 'veiculo',
      entidadeId: 'v1',
      dados: { placa: 'ABC1D23' },
    });

    expect(insert).toHaveBeenCalledWith(auditLog);
    expect(values).toHaveBeenCalledWith({
      atorId: 'sub-1',
      acao: 'veiculo.criado',
      entidade: 'veiculo',
      entidadeId: 'v1',
      origem: 'api',
      dados: { placa: 'ABC1D23' },
    });
  });
});
