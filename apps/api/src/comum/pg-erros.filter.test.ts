import type { ArgumentsHost } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { PgErrosFilter, erroPostgres } from './pg-erros.filter';

function hostFalso() {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('erros do Postgres', () => {
  it('acha o código mesmo embrulhado pelo Drizzle', () => {
    const erro = new Error('Failed query', { cause: { code: '23505', constraint_name: 'x' } });
    expect(erroPostgres(erro)?.code).toBe('23505');
    expect(erroPostgres(new Error('outro'))).toBeNull();
  });

  it('duplicado vira 409', () => {
    const { host, status, json } = hostFalso();
    new PgErrosFilter().catch({ code: '23505', constraint_name: 'veiculos_placa_unique' }, host);
    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 409, restricao: 'veiculos_placa_unique' }),
    );
  });

  it('FK inexistente vira 400', () => {
    const { host, status } = hostFalso();
    new PgErrosFilter().catch({ code: '23503' }, host);
    expect(status).toHaveBeenCalledWith(400);
  });
});
