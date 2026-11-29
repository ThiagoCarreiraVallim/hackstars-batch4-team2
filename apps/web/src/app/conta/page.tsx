import { ROLE_LABELS, SCOPES, isRole, scopesForRoles } from '@frota/auth';
import { tiposResumoDoPapel } from '@frota/domain';
import { Button } from '@frota/ui';
import { getLogtoContext, signOut } from '@logto/next/server-actions';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  ENTRAR_PATH,
  LogtoConfigError,
  destinoSemSessao,
  getLogtoConfig,
  rolesFromClaims,
} from '@/lib/logto';
import { carregarResumosConta } from '@/lib/resumos-whatsapp/api';
import { resumosDaSessao } from '@/lib/resumos-whatsapp/cliente';
import { ResumosWhatsappSecao } from '@/components/conta/resumos-whatsapp';

export const metadata: Metadata = { title: 'Minha conta' };
// lê o cookie de sessão: sempre dinâmica, nunca pré-renderizada no build
export const dynamic = 'force-dynamic';

async function sair() {
  'use server';
  const config = getLogtoConfig();
  await signOut(config, config.baseUrl);
}

export default async function ContaPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const { erro } = await searchParams;
  let config;
  try {
    config = getLogtoConfig();
  } catch (error) {
    if (!(error instanceof LogtoConfigError)) throw error;
    return (
      <Shell>
        <h1 className="text-2xl font-bold text-ink">Login não configurado</h1>
        <p className="text-muted-foreground">
          Faltam variáveis do Logto no servidor. Em desenvolvimento, copie{' '}
          <code>apps/web/.env.example</code> para <code>apps/web/.env.local</code>; no deploy, grave
          no SSM (infra/deploy/README.md, passo do Logto) e refaça o deploy:
        </p>
        <ul className="list-disc pl-6 font-mono text-sm">
          {error.missing.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      </Shell>
    );
  }

  const { isAuthenticated, claims } = await getLogtoContext(config);

  if (!isAuthenticated) {
    const destino = destinoSemSessao(erro);
    if (destino) redirect(destino);
    return (
      <Shell>
        <h1 className="text-2xl font-bold text-ink">Entrar</h1>
        <p role="alert" className="rounded-lg border border-border bg-background p-3 text-sm">
          Não foi possível concluir o login. Tente entrar de novo.
        </p>
        <Link
          href={ENTRAR_PATH}
          prefetch={false}
          className="flex min-h-11 w-fit items-center rounded-lg bg-primary px-5 font-semibold text-white"
        >
          Tentar de novo
        </Link>
      </Shell>
    );
  }

  const roles = rolesFromClaims(claims);
  const scopes = scopesForRoles(roles);
  // #104: só quem tem papel que assina algum resumo consulta a API
  const resumos = tiposResumoDoPapel(roles).length
    ? await carregarResumosConta(resumosDaSessao('pagina'))
    : null;

  return (
    <Shell>
      <h1 className="text-2xl font-bold text-ink">Minha conta</h1>
      <p className="text-muted-foreground">
        {claims?.name ?? claims?.username ?? claims?.email ?? claims?.sub}
      </p>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Perfis</h2>
        {roles.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum perfil atribuído. Peça a um administrador para vincular um perfil.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {roles.map((role) => (
              <li key={role} className="rounded-full bg-primary px-3 py-1 text-sm text-white">
                {isRole(role) ? ROLE_LABELS[role] : role}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Permissões</h2>
        <ul className="grid gap-1 text-sm sm:grid-cols-2">
          {scopes.map((scope) => (
            <li key={scope}>
              <code className="text-primary">{scope}</code> · {SCOPES[scope]}
            </li>
          ))}
        </ul>
      </section>

      {resumos?.resumos ? <ResumosWhatsappSecao inicial={resumos.resumos} /> : null}
      {resumos?.erro ? (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">Resumos no WhatsApp</h2>
          <p className="text-sm text-muted-foreground">{resumos.erro}</p>
        </section>
      ) : null}

      <form action={sair}>
        <Button type="submit" variant="outline">
          Sair
        </Button>
      </form>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-12">
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-white p-6">
        {children}
      </div>
    </main>
  );
}
