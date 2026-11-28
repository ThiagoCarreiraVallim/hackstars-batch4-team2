import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import { chavesParaSnake } from './caixa';

/** Toda resposta JSON sai em snake_case (contrato do agente de WhatsApp). */
@Injectable()
export class SnakeCaseInterceptor implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map((corpo) => chavesParaSnake(corpo)));
  }
}
