import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ZodPipe, esquemaOpenApi, propriedadesParaSnake } from './zod';

const schema = z.object({
  filialId: z.uuid(),
  kmAtual: z.coerce.number().int().min(0).default(0),
  nome: z.string().optional(),
});

describe('ZodPipe', () => {
  const pipe = new ZodPipe(schema);

  it('converte snake_case para camelCase e aplica coerção/padrão', () => {
    expect(
      pipe.transform({ filial_id: '7a000000-0000-4000-8000-000000000001', km_atual: '12' }),
    ).toEqual({ filialId: '7a000000-0000-4000-8000-000000000001', kmAtual: 12 });
  });

  it('erro 400 com o campo em snake_case', () => {
    try {
      pipe.transform({ filial_id: 'nao-e-uuid', km_atual: -1 });
      expect.unreachable();
    } catch (erro) {
      expect(erro).toBeInstanceOf(BadRequestException);
      const corpo = (erro as BadRequestException).getResponse() as {
        erros: { campo: string }[];
      };
      expect(corpo.erros.map((e) => e.campo).sort()).toEqual(['filial_id', 'km_atual']);
    }
  });
});

describe('esquemaOpenApi', () => {
  it('gera OpenAPI com propriedades em snake_case', () => {
    const json = esquemaOpenApi(schema);
    expect(json.$schema).toBeUndefined();
    expect(Object.keys(json.properties ?? {})).toEqual(['filial_id', 'km_atual', 'nome']);
    expect(json.required).toEqual(['filial_id']);
  });
});

describe('propriedadesParaSnake', () => {
  it('troca properties e required, em profundidade', () => {
    expect(
      propriedadesParaSnake({
        properties: { filialId: { type: 'object', properties: { kmAtual: {} } } },
        required: ['filialId'],
        anyOf: [{ properties: { departamentoId: {} } }],
      }),
    ).toEqual({
      properties: { filial_id: { type: 'object', properties: { km_atual: {} } } },
      required: ['filial_id'],
      anyOf: [{ properties: { departamento_id: {} } }],
    });
  });
});
