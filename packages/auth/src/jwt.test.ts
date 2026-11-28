import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { createLogtoTokenVerifier, extractBearerToken } from './jwt';

const endpoint = 'http://localhost:3001/';
const issuer = 'http://localhost:3001/oidc';
const audience = 'https://api.frota.local';

let privateKey: Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];
let verify: ReturnType<typeof createLogtoTokenVerifier>;

beforeAll(async () => {
  const pair = await generateKeyPair('ES384');
  privateKey = pair.privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'ES384' };
  verify = createLogtoTokenVerifier({
    endpoint,
    audience,
    jwks: createLocalJWKSet({ keys: [jwk] }),
  });
});

function token(
  claims: Record<string, unknown>,
  opts: { iss?: string; aud?: string; exp?: string } = {},
) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'ES384', kid: 'k1' })
    .setSubject('user-1')
    .setIssuer(opts.iss ?? issuer)
    .setAudience(opts.aud ?? audience)
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? '5m')
    .sign(privateKey);
}

describe('createLogtoTokenVerifier', () => {
  it('aceita token válido e extrai escopos, papéis e client_id', async () => {
    const result = await verify(
      await token({
        scope: 'veiculos:ler painel:ler',
        roles: ['gestor_filial', 7],
        client_id: 'web',
      }),
    );
    expect(result).toMatchObject({
      sub: 'user-1',
      clientId: 'web',
      scopes: ['veiculos:ler', 'painel:ler'],
      roles: ['gestor_filial'],
    });
  });

  it('tolera token sem scope/roles', async () => {
    const result = await verify(await token({}));
    expect(result).toMatchObject({ scopes: [], roles: [], clientId: null });
  });

  it('rejeita audience errada', async () => {
    await expect(verify(await token({}, { aud: 'https://outra.api' }))).rejects.toThrow();
  });

  it('rejeita issuer errado', async () => {
    await expect(verify(await token({}, { iss: 'https://malicioso/oidc' }))).rejects.toThrow();
  });

  it('rejeita token expirado', async () => {
    await expect(verify(await token({}, { exp: '-1m' }))).rejects.toThrow();
  });

  it('rejeita token sem sub', async () => {
    const semSub = await new SignJWT({})
      .setProtectedHeader({ alg: 'ES384', kid: 'k1' })
      .setIssuer(issuer)
      .setAudience(audience)
      .setExpirationTime('5m')
      .sign(privateKey);
    await expect(verify(semSub)).rejects.toThrow('sub');
  });

  it('usa JWKS remoto por padrão sem chamar a rede na criação', () => {
    expect(typeof createLogtoTokenVerifier({ endpoint, audience })).toBe('function');
  });
});

describe('extractBearerToken', () => {
  it('extrai o token do header', () => {
    expect(extractBearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi');
    expect(extractBearerToken('bearer xyz')).toBe('xyz');
  });

  it('retorna null para header ausente ou inválido', () => {
    expect(extractBearerToken(undefined)).toBeNull();
    expect(extractBearerToken('Basic abc')).toBeNull();
  });
});
