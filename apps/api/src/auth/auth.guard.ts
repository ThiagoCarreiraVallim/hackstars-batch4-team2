import { createHash, timingSafeEqual } from 'node:crypto';
import {
  FUNCOES,
  can,
  extractBearerToken,
  podeFuncao,
  type Funcao,
  type Scope,
  type VerifiedToken,
} from '@frota/auth';
import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { authDesativada, type Config } from '../config/config';
import { CONFIG } from '../core/tokens';
import {
  DESENVOLVIMENTO,
  ESCOPO,
  ESCOPO_PESSOA,
  FUNCAO,
  PERMITE_SENHA_TEMPORARIA,
  PUBLICO,
  SERVICO,
  type Autenticado,
  type RequisicaoAutenticada,
} from './usuario-atual';
import { AssinadorDelegado, ehTokenDelegado } from './token-delegado';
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
 * @Publico(). Aceita o access token do Logto (com sincronização JIT do usuário), o
 * API_SERVICE_TOKEN do agente/MCP ou o token delegado (o agente falando por uma pessoa, #99).
 * Rota com @ExigeEscopo também passa por `can()`.
 * Com AUTH_DISABLED=1 (só fora de produção), requisição sem token vira DESENVOLVIMENTO.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly delegado: AssinadorDelegado;

  constructor(
    private readonly reflector: Reflector,
    @Inject(CONFIG) private readonly config: Config,
    @Inject(VERIFICADOR) private readonly verificar: Verificador,
    private readonly usuarios: UsuariosService,
  ) {
    this.delegado = new AssinadorDelegado(config.API_SERVICE_TOKEN);
  }

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const alvos = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLICO, alvos)) return true;

    const req = ctx
      .switchToHttp()
      .getRequest<RequisicaoAutenticada & { headers: Record<string, string | undefined> }>();
    req.usuario = await this.identificar(req.headers.authorization);
    if (
      req.usuario.trocarSenha &&
      !this.reflector.getAllAndOverride<boolean>(PERMITE_SENHA_TEMPORARIA, alvos)
    ) {
      throw new ForbiddenException({
        statusCode: 403,
        codigo: 'troca_de_senha_obrigatoria',
        message: 'Troque a senha temporária para continuar.',
      });
    }

    // TODO(RBAC): por enquanto só as rotas com @ExigeEscopo checam permissão. Quando houver
    // RBAC geral, marcar o escopo em cada controller (ROLE_SCOPES de @frota/auth).
    const escopo = this.reflector.getAllAndOverride<Scope | Scope[] | undefined>(ESCOPO, alvos);
    const aceitos = escopo === undefined ? [] : Array.isArray(escopo) ? escopo : [escopo];
    const quem = { scopes: req.usuario.escopos, roles: req.usuario.papeis };
    if (aceitos.length > 0 && !aceitos.some((e) => can(quem, e))) {
      throw new ForbiddenException(`Seu perfil não tem a permissão ${aceitos.join(' ou ')}.`);
    }
    const daPessoa = this.reflector.getAllAndOverride<Scope[] | undefined>(ESCOPO_PESSOA, alvos);
    if (req.usuario.tipo === 'pessoa' && daPessoa && !daPessoa.some((e) => can(quem, e))) {
      throw new ForbiddenException(`Seu perfil não tem a permissão ${daPessoa.join(' ou ')}.`);
    }
    const funcao = this.reflector.getAllAndOverride<Funcao | undefined>(FUNCAO, alvos);
    if (funcao && req.usuario !== DESENVOLVIMENTO && !podeFuncao(req.usuario.papeis, funcao)) {
      throw new ForbiddenException(`Seu nível de acesso não permite: ${FUNCOES[funcao]}.`);
    }
    return true;
  }

  private async identificar(authorization: string | undefined): Promise<Autenticado> {
    const token = extractBearerToken(authorization);
    if (!token) {
      if (authDesativada(this.config)) return DESENVOLVIMENTO;
      throw new UnauthorizedException('Envie o header Authorization: Bearer <token>.');
    }
    if (mesmoToken(token, this.config.API_SERVICE_TOKEN)) return SERVICO;
    if (ehTokenDelegado(token)) {
      try {
        return await this.delegado.verificar(token);
      } catch {
        throw new UnauthorizedException('Token delegado inválido ou expirado.');
      }
    }

    let verificado: VerifiedToken;
    try {
      verificado = await this.verificar(token);
    } catch {
      throw new UnauthorizedException('Token inválido ou expirado.');
    }
    return this.usuarios.garantir(verificado);
  }
}
