import { Secao, SecaoCabecalho, EstadoVazio, PaginaCabecalho } from '@frota/ui';
import type { Metadata } from 'next';
import { UsuarioForm } from '@/components/usuario-form';
import { carregarSetoresAtivos } from '@/lib/departamentos/cliente';
import { exigirEscopo } from '@/lib/permissao';
import { criarUsuarioAcao } from '@/lib/usuarios/acoes';
import { OPCOES_PAPEL } from '@/lib/usuarios/apresentacao';

export const metadata: Metadata = { title: 'Novo usuário' };
export const dynamic = 'force-dynamic';

export default async function NovoUsuarioPage() {
  const { permitido } = await exigirEscopo('usuarios:gerir');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não pode criar usuários." />;
  const setores = await carregarSetoresAtivos();
  return (
    <>
      <PaginaCabecalho
        titulo="Novo usuário"
        subtitulo="Cria a conta no Logto e atribui os perfis"
      />
      <Secao>
        <SecaoCabecalho titulo="Dados do usuário" />
        <UsuarioForm modo="criar" papeis={OPCOES_PAPEL} acao={criarUsuarioAcao} setores={setores} />
      </Secao>
    </>
  );
}
