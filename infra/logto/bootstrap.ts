// pnpm logto:bootstrap — configura o Logto local via Management API (idempotente):
//   1. recurso de API "Frota API" + escopos   2. os 4 níveis (#127) com seus escopos
//   3. app web "Frota Web" (Traditional)      4. (opcional) usuários demo_<papel>
// Pré-requisito: app machine-to-machine com acesso à Management API (infra/logto/README.md).
// Papéis e escopos vêm de @frota/auth (fonte única).
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import {
  PAPEIS_LEGADOS,
  ROLES,
  ROLE_LABELS,
  ROLE_SCOPES,
  SCOPES,
  SCOPE_NAMES,
  usuarioDemo,
  type UsuarioDemo,
} from '@frota/auth';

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

// 2. Níveis (#127): cria os que faltam e deixa os escopos de cada um iguais a ROLE_SCOPES
// (acrescenta o que falta e tira o que sobrou). Os papéis legados (admin_ti, financeiro,
// prestador) ficam sem escopo nenhum; quem ainda os tem passa ao nível novo com
// `pnpm logto:migrar-papeis` (dry-run por padrão).
const existingRoles = await api<(Row & { description?: string })[]>('GET', '/roles?page_size=100');
const roleIds = new Map<string, string>();
async function sincronizarEscopos(roleId: string, wanted: string[]) {
  const current = (await api<Row[]>('GET', `/roles/${roleId}/scopes?page_size=100`)).map(
    (s) => s.id,
  );
  const missing = wanted.filter((id) => !current.includes(id));
  const extras = current.filter((id) => !wanted.includes(id));
  if (missing.length > 0) await api('POST', `/roles/${roleId}/scopes`, { scopeIds: missing });
  for (const extra of extras) await api('DELETE', `/roles/${roleId}/scopes/${extra}`);
  return { adicionados: missing.length, removidos: extras.length };
}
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
    if (row.description !== ROLE_LABELS[role]) {
      await api('PATCH', `/roles/${row.id}`, { description: ROLE_LABELS[role] });
    }
    const { adicionados, removidos } = await sincronizarEscopos(row.id, wanted);
    if (adicionados || removidos) {
      console.info(`  ${role}: +${adicionados} / -${removidos} escopos`);
    }
  }
  roleIds.set(role, row.id);
}
console.info(
  `✓ ${ROLES.length} níveis: ${ROLES.map((r) => `${r} (${ROLE_LABELS[r]})`).join(', ')}`,
);
for (const legado of PAPEIS_LEGADOS) {
  const row = existingRoles.find((r) => r.name === legado);
  if (!row) continue;
  const { removidos } = await sincronizarEscopos(row.id, []);
  console.info(
    `· papel legado ${legado}: ${removidos} escopo(s) removido(s); migre quem o tem com pnpm logto:migrar-papeis`,
  );
}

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

// 3b. Tela de login (#56): marca FrotAI, pt-BR, sem cadastro, só usuário + senha (o condutor
// chega com o código de acesso `p_<id>` preenchido pelo /entrar do web), bloqueio do sentinel
// após 5 senhas erradas por 60 min e política de senha. PATCH sobrescreve só estes campos.
const CSS_FROTAI = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap');
body, input, button { font-family: Inter, system-ui, sans-serif !important; }
body { background: linear-gradient(90deg, #0B1020 0 50%, #F5F7FB 50% 100%) !important; }
@media (max-width: 720px) { body { background: #0B1020 !important; } }
main [class*='main'], main form { background: #fff; border-radius: 16px; }
button[type='submit'] { background: linear-gradient(135deg,#4F46E5,#06B6D4) !important; border: 0 !important; }
a[href*='register'], [class*='createAccount'], [class*='signUp'] { display: none !important; }
`;
await api('PATCH', '/sign-in-exp', {
  color: { primaryColor: '#4F46E5', isDarkModeEnabled: false, darkPrimaryColor: '#4F46E5' },
  branding: { logoUrl: `${webBaseUrl}/marca/frotai-logo.png` },
  languageInfo: { autoDetect: false, fallbackLanguage: 'pt-BR' },
  signInMode: 'SignIn',
  signIn: {
    methods: [
      { identifier: 'username', password: true, verificationCode: false, isPasswordPrimary: true },
    ],
  },
  sentinelPolicy: { maxAttempts: 5, lockoutDuration: 60 },
  passwordPolicy: {
    length: { min: 8, max: 64 },
    characterTypes: { min: 1 },
    rejects: {
      pwned: true,
      repetitionAndSequence: true,
      userInfo: true,
      words: ['frotai', 'amazonia', 'senha'],
    },
  },
  customCss: CSS_FROTAI,
});
console.info('✓ tela de login: marca FrotAI, pt-BR, sem cadastro, bloqueio após 5 tentativas');

// 3c. Frases pt-BR da tela do Logto (chaves em infra/logto/README.md). As mensagens de erro
// da senha e do bloqueio vêm do core do Logto; se a 1.46 recusar as chaves, fica só o rótulo.
const FRASES_ROTULO = { input: { username: 'Código de acesso (preenchido)' } };
const FRASES_ERRO = {
  error: {
    invalid_credentials: 'Senha incorreta.',
    verification_blocked_too_many_attempts:
      'Acesso bloqueado após 5 tentativas. Tente de novo em 1 hora ou peça ao gestor da sua filial uma senha nova.',
  },
  session: {
    invalid_credentials: 'Senha incorreta.',
    verification_blocked_too_many_attempts:
      'Acesso bloqueado após 5 tentativas. Tente de novo em 1 hora ou peça ao gestor da sua filial uma senha nova.',
  },
};
try {
  await api('PUT', '/custom-phrases/pt-BR', { ...FRASES_ROTULO, ...FRASES_ERRO });
  console.info('✓ frases pt-BR (rótulo do código de acesso, senha incorreta e bloqueio)');
} catch {
  await api('PUT', '/custom-phrases/pt-BR', FRASES_ROTULO);
  console.warn('! frases pt-BR: o Logto recusou as chaves de erro; ficou só o rótulo');
}

// 3d. Webhook "FrotAI API": login (PostSignIn) e bloqueio (Identifier.Lockout) viram auditoria
// e o espelho `usuarios.bloqueado_ate` na API. Sem API_PUBLIC_URL, pula.
const apiPublicUrl = process.env.API_PUBLIC_URL?.replace(/\/+$/, '');
if (apiPublicUrl) {
  type Hook = Row & { events?: string[]; config?: { url: string }; signingKey?: string };
  const HOOK_NAME = 'FrotAI API';
  const url = `${apiPublicUrl}/auth/eventos-logto`;
  const existente = (await api<Hook[]>('GET', '/hooks')).find((h) => h.name === HOOK_NAME);
  const criarOuAtualizar = (events: string[]) =>
    existente
      ? api<Hook>('PATCH', `/hooks/${existente.id}`, { events, config: { url } })
      : api<Hook>('POST', '/hooks', { name: HOOK_NAME, events, config: { url } });
  let hook: Hook;
  try {
    hook = await criarOuAtualizar(['PostSignIn', 'Identifier.Lockout']);
  } catch {
    // plano B: versão sem Identifier.Lockout; o bloqueio passa a ser visto só no reset
    hook = await criarOuAtualizar(['PostSignIn']);
    console.warn('! webhook sem Identifier.Lockout: o bloqueio não chega à API');
  }
  // a 1.46 não tem GET /hooks/:id/signing-key (só PATCH, que gira a chave): vem no próprio hook
  const signingKey = hook.signingKey ?? (await api<Hook>('GET', `/hooks/${hook.id}`)).signingKey;
  console.info(`✓ webhook "${HOOK_NAME}" → ${url}`);
  console.info(`\nCole em apps/api/.env:\nLOGTO_WEBHOOK_SIGNING_KEY=${signingKey}\n`);
} else {
  console.info('· webhook do Logto pulado: defina API_PUBLIC_URL em infra/.env');
}

// 4. Usuários de demonstração (opcional). O demo_condutor tem o celular do condutor da demo no
// seed (TELEFONE_DEMO_CONDUTOR): a API liga o usuário ao cadastro da pessoa pelo telefone.
if (demoPassword) {
  type UsuarioLogto = { id: string; username: string | null; primaryPhone: string | null };
  const criarUsuario = (corpo: UsuarioDemo) =>
    fetch(`${endpoint}/api/users`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    });
  for (const role of ROLES) {
    let corpo = usuarioDemo(role, demoPassword);
    let response = await criarUsuario(corpo);
    if (response.status === 422) {
      const { code } = (await response.json().catch(() => ({}))) as { code?: string };
      if (code === 'user.phone_already_in_use' && corpo.primaryPhone) {
        console.warn(`! ${corpo.username}: o celular ${corpo.primaryPhone} já é de outro usuário`);
        const { primaryPhone: _, ...semTelefone } = corpo;
        corpo = semTelefone;
        response = await criarUsuario(corpo);
      }
    }
    if (response.status === 422) {
      // já existe: completa o celular do demo_condutor criado antes desta versão
      if (!corpo.primaryPhone) continue;
      const busca = new URLSearchParams({
        'search.username': corpo.username,
        'mode.username': 'exact',
      });
      const existente = (await api<UsuarioLogto[]>('GET', `/users?${busca}`)).find(
        (u) => u.username === corpo.username,
      );
      if (existente && !existente.primaryPhone) {
        try {
          await api('PATCH', `/users/${existente.id}`, { primaryPhone: corpo.primaryPhone });
          console.info(`✓ ${corpo.username}: celular ${corpo.primaryPhone} gravado`);
        } catch (erro) {
          console.warn(`! ${corpo.username}: não gravou o celular (${(erro as Error).message})`);
        }
      }
      continue;
    }
    if (!response.ok)
      throw new Error(
        `POST /users ${corpo.username} → ${response.status}: ${await response.text()}`,
      );
    const user = (await response.json()) as { id: string };
    await api('POST', `/users/${user.id}/roles`, { roleIds: [roleIds.get(role)] });
  }
  console.info(`✓ usuários demo_<papel> dos ${ROLES.length} níveis (senha = LOGTO_DEMO_PASSWORD)`);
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
