import { createLogtoTokenVerifier, type VerifiedToken } from '@frota/auth';
import { createRemoteJWKSet } from 'jose';
import { logtoInterno, type Config } from '../config/config';

/** Token de injeção do verificador de access token do Logto. */
export const VERIFICADOR = Symbol('VERIFICADOR');
export type Verificador = (token: string) => Promise<VerifiedToken>;

/**
 * Issuer = LOGTO_ENDPOINT (URL pública, a mesma que o Logto põe no token); o JWKS é buscado
 * em LOGTO_ENDPOINT_INTERNO quando a API roda dentro do docker compose.
 */
export function criarVerificador(config: Config): Verificador {
  const jwks = config.LOGTO_ENDPOINT_INTERNO
    ? createRemoteJWKSet(new URL(`${logtoInterno(config)}/oidc/jwks`))
    : undefined;
  return createLogtoTokenVerifier({
    endpoint: config.LOGTO_ENDPOINT,
    audience: config.LOGTO_API_RESOURCE,
    jwks,
  });
}
