// O que a aba mostra quando o contexto do condutor não está ok (sem cadastro, 403, erro).
import { EstadoVazio } from '@frota/ui';
import type { ContextoCampo } from '@/lib/campo/contexto';

export function EstadoContexto({ ctx }: { ctx: Exclude<ContextoCampo, { tipo: 'ok' }> }) {
  switch (ctx.tipo) {
    case 'sem_cadastro':
      return (
        <EstadoVazio titulo="Seu usuário não está ligado a um cadastro de pessoa. Fale com a gestão de frota." />
      );
    case 'proibido':
      return <EstadoVazio titulo="Seu perfil não pode ver isto." />;
    case 'erro':
      return (
        <EstadoVazio
          titulo="Não foi possível carregar seus dados. Tente de novo."
          descricao={ctx.mensagem}
        />
      );
    default:
      return null;
  }
}

export function SemVeiculo() {
  return <EstadoVazio titulo="Você não tem veículo vinculado ao seu cadastro." />;
}
