import { Secao, SecaoCabecalho, EstadoVazio, PaginaCabecalho } from '@frota/ui';
import type { Metadata } from 'next';
import { UsuarioForm } from '@/components/usuario-form';
import { carregarSetoresAtivos } from '@/lib/departamentos/cliente';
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
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não pode editar usuários." />;
  const { id } = await params;
  const api = obterUsuariosApi('pagina');
  let usuario: Usuario;
  try {
    usuario = await api.buscar(id);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404)
      return (
        <EstadoVazio titulo="Usuário não encontrado" descricao="Ele pode ter sido excluído." />
      );
    return (
      <EstadoVazio
        titulo="Não foi possível carregar"
        descricao={e instanceof ApiError ? e.message : 'Tente de novo em instantes.'}
      />
    );
  }
  // C4: setores do gestor de filial (sem linha em `usuarios` ainda = nenhum)
  const [setores, marcados] = await Promise.all([
    carregarSetoresAtivos(),
    usuario.papeis.includes('gestor_filial')
      ? api.departamentos(usuario.id).catch(() => [])
      : Promise.resolve([]),
  ]);
  return (
    <>
      <PaginaCabecalho
        titulo={usuario.nome ?? usuario.username ?? 'Usuário'}
        subtitulo={usuario.username ? `@${usuario.username}` : undefined}
      />
      <Secao>
        <SecaoCabecalho titulo="Editar usuário" />
        <UsuarioForm
          modo="editar"
          papeis={OPCOES_PAPEL}
          acao={atualizarUsuarioAcao.bind(null, usuario.id)}
          setores={setores}
          telefoneAtual={usuario.telefone}
          inicial={{
            departamentos: marcados,
            username: usuario.username ?? '',
            nome: usuario.nome ?? '',
            email: usuario.email ?? '',
            papeis: usuario.papeis,
            suspenso: usuario.suspenso,
          }}
        />
      </Secao>
    </>
  );
}
