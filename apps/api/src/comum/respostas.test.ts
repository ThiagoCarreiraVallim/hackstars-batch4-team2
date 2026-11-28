import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { idPipe, respostaLista, respostaUm } from './respostas';

describe('respostas', () => {
  it('documenta lista e objeto em snake_case', () => {
    const schema = z.object({ kmAtual: z.number() });
    expect(respostaLista(schema).schema).toMatchObject({
      type: 'array',
      items: { properties: { km_atual: { type: 'number' } } },
    });
    expect(respostaUm(schema).schema).toMatchObject({ properties: { km_atual: {} } });
  });

  it('idPipe exige UUID', () => {
    expect(idPipe.transform('7a000000-0000-4000-8000-000000000001')).toBe(
      '7a000000-0000-4000-8000-000000000001',
    );
    expect(() => idPipe.transform('x')).toThrow(BadRequestException);
  });
});
