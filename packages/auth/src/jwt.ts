// Verificação de access tokens do Logto para qualquer backend (Node, Bun, edge).
// Usa o JWKS público do Logto: nenhuma chamada à Management API, sem segredo.
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { JWTPayload, JWTVerifyGetKey } from 'jose';

export interface LogtoVerifierOptions {
  /** URL do Logto, ex.: http://localhost:3001 */
  endpoint: string;
  /** Indicador do recurso de API (audience), ex.: https://api.frota.local */
  audience: string;
  /** Para testes: conjunto de chaves local em vez do JWKS remoto. */
  jwks?: JWTVerifyGetKey;
}

export interface VerifiedToken {
  sub: string;
  clientId: string | null;
  scopes: string[];
  roles: string[];
  payload: JWTPayload;
}

export function createLogtoTokenVerifier(options: LogtoVerifierOptions) {
  const issuer = `${options.endpoint.replace(/\/+$/, '')}/oidc`;
  const jwks = options.jwks ?? createRemoteJWKSet(new URL(`${issuer}/jwks`));

  return async function verify(token: string): Promise<VerifiedToken> {
    const { payload } = await jwtVerify(token, jwks, { issuer, audience: options.audience });
    if (!payload.sub) throw new Error('Token sem "sub".');
    const scope = typeof payload.scope === 'string' ? payload.scope : '';
    const roles = Array.isArray(payload.roles) ? payload.roles : [];
    return {
      sub: payload.sub,
      clientId: typeof payload.client_id === 'string' ? payload.client_id : null,
      scopes: scope.split(' ').filter(Boolean),
      roles: roles.filter((role): role is string => typeof role === 'string'),
      payload,
    };
  };
}

/** Extrai o token de um header `Authorization: Bearer <token>`. */
export function extractBearerToken(header: string | null | undefined): string | null {
  return header?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? null;
}
