import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { categorizar, textoErro } from './erros';

describe('erros das ferramentas', () => {
  it('zod vira INVALID_INPUT com o campo em snake_case', () => {
    const r = z.object({ filialId: z.uuid() }).safeParse({ filialId: 'x' });
    expect(categorizar(r.error)).toEqual({
      categoria: 'INVALID_INPUT',
      mensagem: expect.stringMatching(/^filial_id: /),
    });
    const raiz = z.string().safeParse(1);
    expect(categorizar(raiz.error).mensagem).toMatch(/^\(argumentos\): /);
  });

  it('HTTP vira a categoria do status, com a mensagem do service', () => {
    expect(categorizar(new NotFoundException('Veículo não encontrado.'))).toEqual({
      categoria: 'NOT_FOUND',
      mensagem: 'Veículo não encontrado.',
    });
    expect(categorizar(new ForbiddenException('Sem perfil.')).categoria).toBe('UNAUTHORIZED');
    expect(categorizar(new BadRequestException({ message: ['a', 'b'] })).mensagem).toBe('a; b');
    expect(categorizar(new HttpException('texto', 409))).toEqual({
      categoria: 'CONFLICT',
      mensagem: 'texto',
    });
    expect(categorizar(new HttpException({ outro: 1 }, 429)).categoria).toBe('RATE_LIMITED');
  });

  it('5xx e erro desconhecido viram INTERNAL sem vazar a mensagem', () => {
    expect(categorizar(new HttpException('detalhe interno', 503))).toEqual({
      categoria: 'INTERNAL',
      mensagem: 'Falha ao consultar.',
    });
    expect(categorizar(new Error('senha do banco'))).toEqual({
      categoria: 'INTERNAL',
      mensagem: 'Falha ao consultar.',
    });
  });

  it('RangeError (período longo) é erro de entrada', () => {
    expect(categorizar(new RangeError('Período de no máximo 24 meses.'))).toEqual({
      categoria: 'INVALID_INPUT',
      mensagem: 'Período de no máximo 24 meses.',
    });
  });

  it('texto com categoria e dica', () => {
    expect(textoErro('NOT_FOUND', 'x')).toMatch(/^\[NOT_FOUND\] x\n.+/);
  });
});
