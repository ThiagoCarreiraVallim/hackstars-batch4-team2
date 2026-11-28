import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { SnakeCaseInterceptor } from './snake-case.interceptor';

describe('SnakeCaseInterceptor', () => {
  it('converte a resposta para snake_case', async () => {
    const next: CallHandler = { handle: () => of({ kmAtual: 10, cartao: { cartaoFinal: '1' } }) };
    const saida = await firstValueFrom(
      new SnakeCaseInterceptor().intercept({} as ExecutionContext, next),
    );
    expect(saida).toEqual({ km_atual: 10, cartao: { cartao_final: '1' } });
  });
});
