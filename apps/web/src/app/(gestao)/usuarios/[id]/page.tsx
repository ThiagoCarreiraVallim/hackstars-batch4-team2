import { Card, CardHeader, EmptyState, PageHeader } from '@frota/ui';
import type { Metadata } from 'next';
import { UsuarioForm } from '@/components/usuario-form';
import { exigirEscopo } from '@/lib/permissao';
import { atualizarUsuarioAcao } from '@/lib/usuarios/acoes';
import { ApiError, type Usuario } from '@/lib/usuarios/api';
import { OPCOES_PAPEL } from '@/lib/usuarios/apresentacao';
import { obterUsuariosApi } from '@/lib/usuarios/cliente';

export const metadata: Metadata = { title: 'Editar usuário' };
export const dynamic = 'force-dynamic';

export default async function EditarUsuarioPage({ params }: { params: Promise<{ id: string }> }) {
  const { permitido } = await exigirEscopo('usuarios:gerir');
  if (!permitido)
    return <EmptyState titulo="Sem permissão" descricao="Seu perfil não pode editar usuários." />;
  const { id } = await params;
  let usuario: Usuario;
  try {
    usuario = await obterUsuariosApi('pagina').buscar(id);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404)
      return <EmptyState titulo="Usuário não encontrado" descricao="Ele pode ter sido excluído." />;
    return (
      <EmptyState
        titulo="Não foi possível carregar"
        descricao={e instanceof ApiError ? e.message : 'Tente de novo em instantes.'}
      />
    );
  }
  return (
    <>
      <PageHeader
        titulo={usuario.nome ?? usuario.username ?? 'Usuário'}
        subtitulo={usuario.username ? `@${usuario.username}` : undefined}
      />
      <Card>
        <CardHeader titulo="Editar usuário" />
        <UsuarioForm
          modo="editar"
          papeis={OPCOES_PAPEL}
          acao={atualizarUsuarioAcao.bind(null, usuario.id)}
          inicial={{
            username: usuario.username ?? '',
            nome: usuario.nome ?? '',
            email: usuario.email ?? '',
            papeis: usuario.papeis,
            suspenso: usuario.suspenso,
          }}
        />
      </Card>
    </>
  );
}
