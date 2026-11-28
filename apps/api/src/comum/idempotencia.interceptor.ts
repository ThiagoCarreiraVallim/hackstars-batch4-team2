// Idempotência das gravações do agente (WhatsApp reenvia; a rede cai no meio).
//
//   @Post() @Idempotente()
//   criar(@Body(new ZodPipe(schema)) dados) { ... return repetido(existente) ... }
//
// O cliente manda `Idempotency-Key: <id_mensagem>`. O interceptor:
//   1. copia a chave para `id_mensagem` do corpo (ou recusa se as duas divergem);
//   2. se o service devolveu `repetido(registro)`, responde 200 com o registro (novo = 201);
//   3. se duas requisições iguais correram juntas e uma bateu no UNIQUE de id_mensagem,
//      roda o handler de novo: agora ele acha o registro e devolve `repetido`.
import {
  BadRequestException,
  HttpStatus,
  Injectable,
  UseInterceptors,
  applyDecorators,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { ApiHeader } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { catchError, map, throwError, type Observable } from 'rxjs';
import { erroPostgres } from './pg-erros.filter';

export const CABECALHO_IDEMPOTENCIA = 'idempotency-key';
export const TAMANHO_MAXIMO_CHAVE = 200;

/** Embrulho que o service devolve quando o registro com a mesma chave já existia. */
export class Repetido<T> {
  constructor(readonly registro: T) {}
}
export const repetido = <T>(registro: T) => new Repetido(registro);
/** Tira o embrulho (uso interno de services que chamam outros services). */
export const desembrulhar = <T>(valor: T | Repetido<T>): T =>
  valor instanceof Repetido ? valor.registro : valor;

/** Violação do UNIQUE de id_mensagem (constraint `<tabela>_idMensagem_unique`). */
export function duplicouIdMensagem(erro: unknown): boolean {
  const pg = erroPostgres(erro);
  return pg?.code === '23505' && /idmensagem/i.test(pg.constraint_name ?? '');
}

function chaveDoCabecalho(req: Request): string | undefined {
  const bruto = req.headers[CABECALHO_IDEMPOTENCIA];
  if (bruto === undefined) return undefined;
  const chave = (Array.isArray(bruto) ? bruto[0] : bruto)?.trim() ?? '';
  if (!chave || chave.length > TAMANHO_MAXIMO_CHAVE) {
    throw new BadRequestException(
      `Idempotency-Key deve ter de 1 a ${TAMANHO_MAXIMO_CHAVE} caracteres.`,
    );
  }
  return chave;
}

@Injectable()
export class IdempotenciaInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = ctx.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const chave = chaveDoCabecalho(req);
    const corpo = req.body as Record<string, unknown> | undefined;
    if (chave !== undefined && corpo && typeof corpo === 'object' && !Array.isArray(corpo)) {
      const doCorpo = corpo.id_mensagem ?? corpo.idMensagem;
      if (doCorpo != null && doCorpo !== chave) {
        throw new BadRequestException('Idempotency-Key diferente de id_mensagem no corpo.');
      }
      if (corpo.idMensagem === undefined) corpo.id_mensagem = chave;
    }

    const executar = () =>
      next.handle().pipe(
        map((valor) => {
          if (!(valor instanceof Repetido)) return valor;
          responderComo200(res);
          return valor.registro;
        }),
      );

    return executar().pipe(
      catchError((erro: unknown) =>
        duplicouIdMensagem(erro) ? executar() : throwError(() => erro),
      ),
    );
  }
}

/**
 * O Nest aplica o status da rota (201 no POST) depois dos interceptors; aqui o 201 vira 200
 * só nesta resposta. Outros códigos (ex.: erro depois daqui) passam normalmente.
 */
function responderComo200(res: Response) {
  const original = res.status.bind(res);
  res.setHeader('Idempotent-Replayed', 'true');
  original(HttpStatus.OK);
  res.status = ((codigo: number) =>
    codigo === HttpStatus.CREATED ? res : original(codigo)) as Response['status'];
}

/** Liga a idempotência na rota e documenta o header no Swagger. */
export const Idempotente = () =>
  applyDecorators(
    UseInterceptors(IdempotenciaInterceptor),
    ApiHeader({
      name: 'Idempotency-Key',
      required: false,
      description:
        'id_mensagem do WhatsApp (ou outro id único do cliente). Repetir a chave devolve o ' +
        'registro já gravado com 200 e o header Idempotent-Replayed: true.',
    }),
  );
