// pnpm logto:migrar-papeis — migra no Logto quem ainda tem um papel extinto no #127:
//   admin_ti → gestao_frota · financeiro → diretoria · prestador → sem papel (fica sem acesso)
// Dry-run por padrão: só lista o que mudaria. Para gravar: `pnpm logto:migrar-papeis --aplicar`.
// Idempotente: quem já não tem papel legado não muda. Papéis de outros apps ficam.
// Usa o mesmo app M2M do bootstrap (infra/logto/README.md). Em produção quem roda é uma pessoa.
// Depois de aplicar, `POST /auth/sincronizar` (ou o próximo login) atualiza a tabela `usuarios`;
// a migração do banco 0026 já levou `usuarios.papel`/`papeis_logto` ao mapeamento, com audit_log.
import { MIGRACAO_PAPEIS, PAPEIS_LEGADOS, ROLES, planoMigracaoPapeis } from '@frota/auth';

function env(name: string, fallback?: string): string {
  const value = process.env[name] || fallback;
  if (!value) {
    console.error(`✖ Defina ${name} em infra/.env (veja infra/logto/README.md).`);
    process.exit(1);
  }
  return value;
}

const aplicar = process.argv.includes('--aplicar');
const endpoint = env('LOGTO_ENDPOINT', 'http://localhost:3001').replace(/\/+$/, '');
const m2mId = env('LOGTO_M2M_APP_ID');
const m2mSecret = env('LOGTO_M2M_APP_SECRET');

const tokenResponse = await fetch(`${endpoint}/oidc/token`, {
  method: 'POST',
  headers: {
    authorization: `Basic ${Buffer.from(`${m2mId}:${m2mSecret}`).toString('base64')}`,
    'content-type': 'application/x-www-form-urlencoded',
  },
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

type Papel = { id: string; name: string };
type Usuario = { id: string; username: string | null };

/** Todas as páginas de uma lista do Logto (page_size máximo = 100). */
async function todas<T>(caminho: string): Promise<T[]> {
  const itens: T[] = [];
  for (let pagina = 1; ; pagina++) {
    const sep = caminho.includes('?') ? '&' : '?';
    const lote = await api<T[]>('GET', `${caminho}${sep}page_size=100&page=${pagina}`);
    itens.push(...lote);
    if (lote.length < 100) return itens;
  }
}

const papeis = await todas<Papel>('/roles');
const idDoPapel = new Map(papeis.map((p) => [p.name, p.id]));
const faltando = ROLES.filter((r) => !idDoPapel.has(r));
if (faltando.length) {
  console.error(`✖ Faltam os níveis ${faltando.join(', ')} no Logto: rode pnpm logto:bootstrap.`);
  process.exit(1);
}

// Quem tem algum papel legado (uma conta pode ter mais de um)
const contas = new Map<string, Usuario>();
for (const legado of PAPEIS_LEGADOS) {
  const id = idDoPapel.get(legado);
  if (!id) continue;
  for (const u of await todas<Usuario>(`/roles/${id}/users`)) contas.set(u.id, u);
}

console.info(
  `${aplicar ? 'Aplicando' : 'Dry-run (nada é gravado; use --aplicar)'}: ` +
    `${contas.size} conta(s) com papel legado. Mapa: ` +
    PAPEIS_LEGADOS.map((p) => `${p} → ${MIGRACAO_PAPEIS[p] ?? 'sem papel'}`).join(', '),
);

let semAcesso = 0;
for (const u of contas.values()) {
  const atuais = (await api<Papel[]>('GET', `/users/${u.id}/roles`)).map((p) => p.name);
  const plano = planoMigracaoPapeis(atuais);
  if (!plano.remover.length) continue;
  if (plano.semAcesso) semAcesso++;
  // só id e username (opaco p_<id> ou demo_*): nada de nome, e-mail ou telefone no log
  console.info(
    `  ${u.id} (${u.username ?? 'sem username'}): ` +
      `+[${plano.adicionar.join(', ')}] -[${plano.remover.join(', ')}]` +
      (plano.semAcesso ? ' · fica sem acesso' : ''),
  );
  if (!aplicar) continue;
  if (plano.adicionar.length) {
    await api('POST', `/users/${u.id}/roles`, {
      roleIds: plano.adicionar.map((r) => idDoPapel.get(r)!),
    });
  }
  for (const legado of plano.remover) {
    await api('DELETE', `/users/${u.id}/roles/${idDoPapel.get(legado)!}`);
  }
}

console.info(
  `${aplicar ? '✓ migradas' : '· seriam migradas'} ${contas.size} conta(s); ${semAcesso} sem acesso.` +
    (aplicar ? ' Rode POST /auth/sincronizar na API para atualizar a tabela usuarios.' : ''),
);
