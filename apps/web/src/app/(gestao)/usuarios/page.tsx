import { ROLE_LABELS } from '@frota/auth';
import {
  Button,
  Secao,
  DataTable,
  EstadoVazio,
  PaginaCabecalho,
  StatusBadge,
  TextField,
  buttonVariants,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { formatarDataHora } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';
import { ApiError, type ListaUsuarios, type Usuario } from '@/lib/usuarios/api';
import { AVISOS, TAMANHO_PAGINA, hrefLista, lerPagina } from '@/lib/usuarios/apresentacao';
import { obterUsuariosApi } from '@/lib/usuarios/cliente';

export const metadata: Metadata = { title: 'Usuários' };
export const dynamic = 'force-dynamic';

export default async function UsuariosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { permitido } = await exigirEscopo('usuarios:gerir');
  if (!permitido)
    return (
      <EstadoVazio
        titulo="Sem permissão"
        descricao="Só quem gere perfis e permissões vê usuários."
      />
    );
  const filtro = await searchParams;
  const pagina = lerPagina(filtro.pagina);
  const busca = filtro.busca?.trim() || undefined;
  let lista: ListaUsuarios | null = null;
  let erro: string | null = null;
  try {
    lista = await obterUsuariosApi('pagina').listar({ busca, pagina, porPagina: TAMANHO_PAGINA });
  } catch (e) {
    erro = e instanceof ApiError ? e.message : 'Não foi possível carregar os usuários.';
  }
  const aviso = filtro.ok ? AVISOS[filtro.ok] : undefined;
  const totalPaginas = lista ? Math.max(1, Math.ceil(lista.total / TAMANHO_PAGINA)) : 1;
  return (
    <>
      <PaginaCabecalho
        titulo="Usuários"
        subtitulo="Contas e perfis de acesso, gerenciados no Logto"
        acoes={
          <Link href="/usuarios/novo" className={buttonVariants()}>
            Novo usuário
          </Link>
        }
      />
      {aviso && (
        <p
          role="status"
          className="rounded-lg bg-sucesso-suave px-4 py-3 text-sm font-semibold text-sucesso"
        >
          {aviso}
        </p>
      )}
      <Secao>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <div className="min-w-64 flex-1">
            <TextField
              id="busca"
              name="busca"
              rotulo="Buscar"
              placeholder="Nome, usuário ou e-mail"
              defaultValue={busca}
            />
          </div>
          <Button type="submit">Buscar</Button>
          <Link href="/usuarios" className={buttonVariants({ variant: 'outline' })}>
            Limpar
          </Link>
        </form>
      </Secao>
      {erro && (
        <p
          role="alert"
          className="rounded-lg bg-critico-suave px-4 py-3 text-sm font-semibold text-critico"
        >
          {erro}
        </p>
      )}
      {lista && (
        <Secao className="p-2">
          <DataTable<Usuario>
            legenda="Lista de usuários"
            linhas={lista.itens}
            chaveLinha={(u) => u.id}
            vazio="Nenhum usuário encontrado."
            colunas={[
              {
                chave: 'nome',
                titulo: 'Nome',
                render: (u) => (
                  <div className="flex flex-col">
                    <span className="font-bold text-ink">{u.nome ?? u.username ?? u.id}</span>
                    {u.username && <span className="text-muted-foreground">@{u.username}</span>}
                  </div>
                ),
              },
              { chave: 'email', titulo: 'E-mail', render: (u) => u.email ?? '—' },
              {
                chave: 'papeis',
                titulo: 'Perfis',
                render: (u) =>
                  u.papeis.length === 0 ? (
                    <StatusBadge tom="atencao">Sem perfil</StatusBadge>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {u.papeis.map((p) => (
                        <StatusBadge key={p} tom="info">
                          {ROLE_LABELS[p]}
                        </StatusBadge>
                      ))}
                    </div>
                  ),
              },
              {
                chave: 'situacao',
                titulo: 'Situação',
                render: (u) =>
                  u.suspenso ? (
                    <StatusBadge tom="critico">Suspenso</StatusBadge>
                  ) : (
                    <StatusBadge tom="sucesso">Ativo</StatusBadge>
                  ),
              },
              {
                chave: 'acesso',
                titulo: 'Último acesso',
                render: (u) =>
                  u.ultimoAcessoEm ? formatarDataHora(new Date(u.ultimoAcessoEm)) : 'Nunca',
              },
              {
                chave: 'acoes',
                titulo: <span className="sr-only">Ações</span>,
                alinhar: 'direita',
                render: (u) => (
                  <Link
                    href={`/usuarios/${encodeURIComponent(u.id)}`}
                    className="inline-flex min-h-11 items-center font-bold text-primary hover:underline"
                  >
                    Editar
                  </Link>
                ),
              },
            ]}
          />
          <nav
            aria-label="Paginação"
            className="flex items-center justify-between gap-3 px-3 py-2 text-sm text-muted-foreground"
          >
            <span>
              {lista.total} usuário{lista.total === 1 ? '' : 's'} · página {pagina} de{' '}
              {totalPaginas}
            </span>
            <span className="flex gap-2">
              {pagina > 1 && (
                <Link
                  href={hrefLista(busca, pagina - 1)}
                  className={buttonVariants({ variant: 'outline' })}
                >
                  Anterior
                </Link>
              )}
              {pagina < totalPaginas && (
                <Link
                  href={hrefLista(busca, pagina + 1)}
                  className={buttonVariants({ variant: 'outline' })}
                >
                  Próxima
                </Link>
              )}
            </span>
          </nav>
        </Secao>
      )}
    </>
  );
}
