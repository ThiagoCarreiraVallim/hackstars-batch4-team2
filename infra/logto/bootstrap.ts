// pnpm logto:bootstrap — configura o Logto local via Management API (idempotente):
//   1. recurso de API "Frota API" + escopos   2. os 7 papéis com seus escopos
//   3. app web "Frota Web" (Traditional)      4. (opcional) usuários demo_<papel>
// Pré-requisito: app machine-to-machine com acesso à Management API (infra/logto/README.md).
// Papéis e escopos vêm de @frota/auth (fonte única).
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { ROLES, ROLE_LABELS, ROLE_SCOPES, SCOPES, SCOPE_NAMES } from '@frota/auth';

function env(name: string, fallback?: string): string {
  const value = process.env[name] || fallback;
  if (!value) {
    console.error(
      `✖ Defina ${name} em infra/.env (veja infra/.env.example e infra/logto/README.md).`,
    );
    process.exit(1);
  }
  return value;
}

const endpoint = env('LOGTO_ENDPOINT', 'http://localhost:3001').replace(/\/+$/, '');
const m2mId = env('LOGTO_M2M_APP_ID');
const m2mSecret = env('LOGTO_M2M_APP_SECRET');
const apiIndicator = env('LOGTO_API_RESOURCE', 'https://api.frota.local');
const webBaseUrl = env('WEB_BASE_URL', 'http://localhost:3000').replace(/\/+$/, '');
const demoPassword = process.env.LOGTO_DEMO_PASSWORD;

const tokenResponse = await fetch(`${endpoint}/oidc/token`, {
  method: 'POST',
  headers: {
    authorization: `Basic ${Buffer.from(`${m2mId}:${m2mSecret}`).toString('base64')}`,
    'content-type': 'application/x-www-form-urlencoded',
  },
  // Logto OSS: indicador fixo da Management API do tenant default
  body: new URLSearchParams({
    grant_type: 'client_credentials',
    resource: 'https://default.logto.app/api',
    scope: 'all',
  }),
});
if (!tokenResponse.ok) {
  console.error(`✖ Token M2M recusado (${tokenResponse.status}): ${await tokenResponse.text()}`);
  process.exit(1);
}
const { access_token: token } = (await tokenResponse.json()) as { access_token: string };

async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${endpoint}/api${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok)
    throw new Error(`${method} ${path} → ${response.status}: ${await response.text()}`);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

type Row = { id: string; name: string };

// 1. Recurso de API e escopos
const resources = await api<(Row & { indicator: string })[]>('GET', '/resources?page_size=100');
const resource =
  resources.find((r) => r.indicator === apiIndicator) ??
  (await api<Row>('POST', '/resources', { name: 'Frota API', indicator: apiIndicator }));

const scopeIds = new Map(
  (await api<Row[]>('GET', `/resources/${resource.id}/scopes?page_size=100`)).map((s) => [
    s.name,
    s.id,
  ]),
);
for (const name of SCOPE_NAMES) {
  if (scopeIds.has(name)) continue;
  const created = await api<Row>('POST', `/resources/${resource.id}/scopes`, {
    name,
    description: SCOPES[name],
  });
  scopeIds.set(name, created.id);
}
console.info(`✓ recurso ${apiIndicator} com ${SCOPE_NAMES.length} escopos`);

// 2. Papéis (cria os que faltam; completa escopos dos existentes)
const existingRoles = await api<Row[]>('GET', '/roles?page_size=100');
const roleIds = new Map<string, string>();
for (const role of ROLES) {
  const wanted = ROLE_SCOPES[role].map((scope) => scopeIds.get(scope)!);
  let row = existingRoles.find((r) => r.name === role);
  if (!row) {
    row = await api<Row>('POST', '/roles', {
      name: role,
      description: ROLE_LABELS[role],
      type: 'User',
      scopeIds: wanted,
    });
  } else {
    const current = new Set(
      (await api<Row[]>('GET', `/roles/${row.id}/scopes?page_size=100`)).map((s) => s.id),
    );
    const missing = wanted.filter((id) => !current.has(id));
    if (missing.length > 0) await api('POST', `/roles/${row.id}/scopes`, { scopeIds: missing });
  }
  roleIds.set(role, row.id);
}
console.info(`✓ ${ROLES.length} papéis: ${ROLES.join(', ')}`);

// 3. App web (Traditional = tem secret, roda no servidor do Next)
const APP_NAME = 'Frota Web';
type App = Row & { secret?: string };
let app = (await api<App[]>('GET', '/applications?page_size=100')).find((a) => a.name === APP_NAME);
const appCreated = !app;
if (!app) {
  app = await api<App>('POST', '/applications', {
    name: APP_NAME,
    type: 'Traditional',
    description: 'Next.js (apps/web)',
    oidcClientMetadata: {
      redirectUris: [`${webBaseUrl}/callback`],
      postLogoutRedirectUris: [webBaseUrl],
    },
  });
}
console.info(`✓ app "${APP_NAME}" (${app.id})${appCreated ? ' criado' : ' já existia'}`);

// Logto ≥ 1.2x não devolve `secret` no app: o secret fica em /applications/:id/secrets.
if (!app.secret) {
  type Secret = { value: string; expiresAt: number | null };
  const secrets = await api<Secret[]>('GET', `/applications/${app.id}/secrets`);
  app.secret = secrets.find((s) => s.expiresAt === null || s.expiresAt > Date.now())?.value;
}

// 3b. Tela de login: sem marca do Logto, cor da Frota (token primary), pt-BR, sem cadastro
// (usuários vêm do admin ou deste script). PATCH sobrescreve só estes campos.
await api('PATCH', '/sign-in-exp', {
  color: { primaryColor: '#2b2173', isDarkModeEnabled: false, darkPrimaryColor: '#2b2173' },
  branding: {},
  languageInfo: { autoDetect: false, fallbackLanguage: 'pt-BR' },
  signInMode: 'SignIn',
});
console.info('✓ tela de login: marca da Frota, pt-BR, sem cadastro');

// 4. Usuários de demonstração (opcional)
if (demoPassword) {
  for (const role of ROLES) {
    const username = `demo_${role}`;
    const response = await fetch(`${endpoint}/api/users`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ username, password: demoPassword, name: `Demo ${ROLE_LABELS[role]}` }),
    });
    if (response.status === 422) continue; // já existe
    if (!response.ok)
      throw new Error(`POST /users ${username} → ${response.status}: ${await response.text()}`);
    const user = (await response.json()) as { id: string };
    await api('POST', `/users/${user.id}/roles`, { roleIds: [roleIds.get(role)] });
  }
  console.info(`✓ usuários demo_<papel> (senha = LOGTO_DEMO_PASSWORD)`);
}

// Saída: variáveis do apps/web/.env.local
const webEnvPath = new URL('../../apps/web/.env.local', import.meta.url);
const lines = [
  `LOGTO_ENDPOINT=${endpoint}`,
  `LOGTO_APP_ID=${app.id}`,
  `LOGTO_APP_SECRET=${app.secret ?? ''}`,
  `LOGTO_BASE_URL=${webBaseUrl}`,
  `LOGTO_COOKIE_SECRET=${randomBytes(32).toString('base64url')}`,
  `LOGTO_API_RESOURCE=${apiIndicator}`,
];
if (!existsSync(webEnvPath) && app.secret) {
  writeFileSync(webEnvPath, `${lines.join('\n')}\n`);
  console.info('✓ apps/web/.env.local criado');
} else {
  console.info(
    '\nCole em apps/web/.env.local (secret do app: console › Applications › Frota Web):\n',
  );
  console.info(lines.join('\n'));
}
