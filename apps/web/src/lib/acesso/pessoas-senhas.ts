// Tela "Pessoas e senhas" (#56): textos e leitura dos filtros. Sem I/O.
import type { Role } from '@frota/auth';
import type { Acesso } from './api';

export function ehGestorFilial(papeis: readonly Role[]): boolean {
  return papeis.includes('gestor_filial') && !papeis.includes('gestao_frota');
}

/** Aviso do topo: o gestor de filial vê só a sua área; cadastro é com a gestão de frota. */
export function avisoArea(gestorFilial: boolean, itens: Acesso[]): string {
  const final =
    'Cadastro e mudanças de dados são feitos pelo Gestor de Frota. Aqui você pode resetar senhas.';
  if (!gestorFilial) return final;
  const setores = [...new Set(itens.map((i) => i.departamento).filter(Boolean))];
  const area = setores.length ? `do setor ${setores.join(', ')}` : 'da sua filial';
  return `Você vê só as pessoas ${area}. ${final}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Filtros da URL (?filial_id=&busca=), já limpos. */
export function lerFiltros(q: Record<string, string | undefined>) {
  const filialId = q.filial_id && UUID.test(q.filial_id) ? q.filial_id : undefined;
  const busca = q.busca?.trim().slice(0, 80) || undefined;
  return { filialId, busca };
}
