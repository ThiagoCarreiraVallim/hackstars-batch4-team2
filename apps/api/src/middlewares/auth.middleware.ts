import { can, extractBearerToken, type Scope, type VerifiedToken } from '@frota/auth';
import type { RequestHandler } from 'express';
import { HttpError } from '../lib/errors';

export interface Ator {
  /** `sub` do Logto. */
  sub: string;
  scopes: string[];
}

type Verificador = (token: string) => Promise<Pick<VerifiedToken, 'sub' | 'scopes' | 'roles'>>;

/** Autenticação (access token do Logto) e autorização por escopo, negando por padrão. */
export class AuthMiddleware {
  constructor(
    private readonly verificar: Verificador,
    private readonly desativado = false,
  ) {}

  exigir(escopo: Scope): RequestHandler {
    return async (req, res, next) => {
      if (this.desativado) {
        res.locals.ator = { sub: 'dev', scopes: [escopo] } satisfies Ator;
        next();
        return;
      }
      const token = extractBearerToken(req.header('authorization'));
      if (!token) throw new HttpError(401, 'Token ausente');
      let verificado;
      try {
        verificado = await this.verificar(token);
      } catch {
        throw new HttpError(401, 'Token inválido');
      }
      if (!can({ scopes: verificado.scopes, roles: verificado.roles }, escopo)) {
        throw new HttpError(403, 'Sem permissão');
      }
      res.locals.ator = { sub: verificado.sub, scopes: verificado.scopes } satisfies Ator;
      next();
    };
  }
}
