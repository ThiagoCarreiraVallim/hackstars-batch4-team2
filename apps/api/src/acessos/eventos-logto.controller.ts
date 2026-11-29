// Webhook do Logto (PostSignIn e Identifier.Lockout). Precisa do corpo cru para conferir a
// assinatura HMAC: `rawBody: true` no NestFactory.create (src/app.ts). Não loga o payload.
import { Controller, Headers, HttpCode, Post, Req, type RawBodyRequest } from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import type { Request } from 'express';
import { Publico } from '../auth/usuario-atual';
import { AcessosService } from './acessos.service';

@Controller('auth')
export class EventosLogtoController {
  constructor(private readonly acessos: AcessosService) {}

  @Post('eventos-logto')
  @Publico()
  @HttpCode(204)
  @ApiExcludeEndpoint()
  async receber(
    @Req() req: RawBodyRequest<Request>,
    @Headers('logto-signature-sha-256') assinatura: string | undefined,
  ): Promise<void> {
    await this.acessos.eventoLogto(req.rawBody, assinatura);
  }
}
