import { createHash, timingSafeEqual } from 'node:crypto';
import { extractBearerToken, type VerifiedToken } from '@frota/auth';
import {
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Config } from '../config/config';
import { CONFIG } from '../core/tokens';
import { PUBLICO, SERVICO, type RequisicaoAutenticada } from './usuario-atual';
import { UsuariosService } from './usuarios.service';
import { VERIFICADOR, type Verificador } from './verificador';

/** Compara sem vazar tempo nem tamanho. */
export function mesmoToken(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Guard global: toda rota exige `Authorization: Bearer <token>`, exceto as marcadas com
 * @Publico(). Aceita o access token do Logto (com sincronização JIT do usuário) ou o
 * API_SERVICE_TOKEN do agente/MCP.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(CONFIG) private readonly config: Config,
    @Inject(VERIFICADOR) private readonly verificar: Verificador,
    private readonly usuarios: UsuariosService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const publico = this.reflector.getAllAndOverride<boolean>(PUBLICO, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (publico) return true;

    const req = ctx
      .switchToHttp()
      .getRequest<RequisicaoAutenticada & { headers: Record<string, string | undefined> }>();
    const token = extractBearerToken(req.headers.authorization);
    if (!token) throw new UnauthorizedException('Envie o header Authorization: Bearer <token>.');

    if (mesmoToken(token, this.config.API_SERVICE_TOKEN)) {
      req.usuario = SERVICO;
      return true;
    }

    let verificado: VerifiedToken;
    try {
      verificado = await this.verificar(token);
    } catch {
      throw new UnauthorizedException('Token inválido ou expirado.');
    }
    req.usuario = await this.usuarios.garantir(verificado);
    // TODO(RBAC): por enquanto basta estar autenticado. Quando houver permissão por papel,
    // checar o escopo da rota com can() de @frota/auth (ROLE_SCOPES) aqui.
    return true;
  }
}
