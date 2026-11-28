import { BadRequestException, type CallHandler, type ExecutionContext } from '@nestjs/common';
import { firstValueFrom, of, throwError, defer } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import {
  IdempotenciaInterceptor,
  Repetido,
  desembrulhar,
  duplicouIdMensagem,
  repetido,
} from './idempotencia.interceptor';

function contexto(headers: Record<string, string | string[]>, body: unknown) {
  const status = vi.fn();
  const res = { status, setHeader: vi.fn() };
  status.mockReturnValue(res);
  const req = { headers, body };
  const ctx = {
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  } as unknown as ExecutionContext;
  return { ctx, req, res, status };
}

const interceptor = new IdempotenciaInterceptor();
const responder = (valor: unknown): CallHandler => ({ handle: () => of(valor) });

describe('IdempotenciaInterceptor', () => {
  it('copia a chave do header para id_mensagem do corpo', async () => {
    const { ctx, req } = contexto({ 'idempotency-key': ' w1 ' }, { km: 1 });
    await firstValueFrom(interceptor.intercept(ctx, responder({ id: 'a' })));
    expect(req.body).toEqual({ km: 1, id_mensagem: 'w1' });
  });

  it('aceita a mesma chave no corpo e recusa chave divergente ou vazia', async () => {
    const igual = contexto({ 'idempotency-key': 'w1' }, { id_mensagem: 'w1' });
    await firstValueFrom(interceptor.intercept(igual.ctx, responder({})));
    expect(() =>
      interceptor.intercept(
        contexto({ 'idempotency-key': 'w1' }, { id_mensagem: 'w2' }).ctx,
        responder({}),
      ),
    ).toThrow(BadRequestException);
    expect(() =>
      interceptor.intercept(contexto({ 'idempotency-key': '  ' }, {}).ctx, responder({})),
    ).toThrow(/Idempotency-Key/);
    expect(() =>
      interceptor.intercept(
        contexto({ 'idempotency-key': 'x'.repeat(201) }, {}).ctx,
        responder({}),
      ),
    ).toThrow(BadRequestException);
  });

  it('sem header não mexe no corpo', async () => {
    const { ctx, req } = contexto({}, { km: 1 });
    await firstValueFrom(interceptor.intercept(ctx, responder({ id: 'a' })));
    expect(req.body).toEqual({ km: 1 });
  });

  it('registro repetido sai com 200 e o 201 da rota é ignorado', async () => {
    const { ctx, res, status } = contexto({ 'idempotency-key': ['w1'] }, {});
    const saida = await firstValueFrom(
      interceptor.intercept(ctx, responder(repetido({ id: 'a' }))),
    );
    expect(saida).toEqual({ id: 'a' });
    expect(status).toHaveBeenCalledWith(200);
    expect(res.setHeader).toHaveBeenCalledWith('Idempotent-Replayed', 'true');
    res.status(201);
    expect(status).not.toHaveBeenCalledWith(201);
    res.status(500);
    expect(status).toHaveBeenCalledWith(500);
  });

  it('corrida no UNIQUE de id_mensagem roda o handler de novo', async () => {
    const { ctx } = contexto({ 'idempotency-key': 'w1' }, {});
    let chamadas = 0;
    const next: CallHandler = {
      handle: () =>
        defer(() => {
          chamadas++;
          if (chamadas === 1) {
            return throwError(() => ({
              code: '23505',
              constraint_name: 'chamados_idMensagem_unique',
            }));
          }
          return of(repetido({ id: 'a' }));
        }),
    };
    expect(await firstValueFrom(interceptor.intercept(ctx, next))).toEqual({ id: 'a' });
    expect(chamadas).toBe(2);
  });

  it('outros erros passam', async () => {
    const { ctx } = contexto({}, {});
    const next: CallHandler = { handle: () => throwError(() => new Error('falhou')) };
    await expect(firstValueFrom(interceptor.intercept(ctx, next))).rejects.toThrow('falhou');
  });
});

describe('auxiliares', () => {
  it('duplicouIdMensagem só para o UNIQUE de id_mensagem', () => {
    expect(
      duplicouIdMensagem({ code: '23505', constraint_name: 'utilizacoes_idMensagem_unique' }),
    ).toBe(true);
    expect(
      duplicouIdMensagem({ code: '23505', constraint_name: 'atendimentos_codigo_unique' }),
    ).toBe(false);
    expect(duplicouIdMensagem(new Error('x'))).toBe(false);
  });

  it('desembrulhar', () => {
    expect(desembrulhar(new Repetido(1))).toBe(1);
    expect(desembrulhar(2)).toBe(2);
  });
});
