// Validação na borda com zod (R7) e documentação Swagger gerada do mesmo schema.
//   @Body(new ZodPipe(criarVeiculoSchema))   @ApiCorpoZod(criarVeiculoSchema)
//   @Query(new ZodPipe(filtrosSchema))        @ApiConsultaZod(filtrosSchema)
// O JSON chega em snake_case; o pipe converte para camelCase antes de validar.
import {
  BadRequestException,
  Injectable,
  applyDecorators,
  type PipeTransform,
} from '@nestjs/common';
import { ApiBody, ApiQuery } from '@nestjs/swagger';
import { z } from 'zod';
import { chavesParaCamel, paraSnake } from './caixa';

export interface ErroCampo {
  campo: string;
  mensagem: string;
}

@Injectable()
export class ZodPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}

  transform(valor: unknown): z.output<T> {
    const resultado = this.schema.safeParse(chavesParaCamel(valor));
    if (resultado.success) return resultado.data;
    const erros: ErroCampo[] = resultado.error.issues.map((issue) => ({
      campo: issue.path.map((p) => (typeof p === 'string' ? paraSnake(p) : String(p))).join('.'),
      mensagem: issue.message,
    }));
    throw new BadRequestException({ statusCode: 400, message: 'Dados inválidos.', erros });
  }
}

type JsonSchema = Record<string, unknown> & { properties?: Record<string, JsonSchema> };

/** Troca os nomes de `properties` e `required` (recursivo) para snake_case. */
export function propriedadesParaSnake(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(propriedadesParaSnake);
  if (!schema || typeof schema !== 'object') return schema;
  const saida: Record<string, unknown> = {};
  for (const [chave, valor] of Object.entries(schema)) {
    if (chave === 'properties' && valor && typeof valor === 'object') {
      saida.properties = Object.fromEntries(
        Object.entries(valor).map(([k, v]) => [paraSnake(k), propriedadesParaSnake(v)]),
      );
    } else if (chave === 'required' && Array.isArray(valor)) {
      saida.required = valor.map((k) => paraSnake(String(k)));
    } else {
      saida[chave] = propriedadesParaSnake(valor);
    }
  }
  return saida;
}

/** Schema OpenAPI 3.0 (snake_case) a partir de um schema zod. */
export function esquemaOpenApi(schema: z.ZodType, io: 'input' | 'output' = 'input'): JsonSchema {
  const json = z.toJSONSchema(schema, { target: 'openapi-3.0', unrepresentable: 'any', io });
  delete (json as Record<string, unknown>).$schema;
  return propriedadesParaSnake(json) as JsonSchema;
}

export const ApiCorpoZod = (schema: z.ZodType) => ApiBody({ schema: esquemaOpenApi(schema) });

/** Um @ApiQuery por campo do objeto zod. */
export function ApiConsultaZod(schema: z.ZodObject) {
  const json = esquemaOpenApi(schema);
  const obrigatorios = new Set((json.required as string[] | undefined) ?? []);
  return applyDecorators(
    ...Object.entries(json.properties ?? {}).map(([nome, prop]) =>
      ApiQuery({
        name: nome,
        required: obrigatorios.has(nome) && !('default' in prop),
        schema: prop,
      }),
    ),
  );
}
