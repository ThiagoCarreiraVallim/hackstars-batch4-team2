// Lista de conversas da tela: busca pelo título (sem acento e sem caixa) e a conversa nova que
// entra no topo assim que o `start` chega, antes da lista voltar da API.
import { tituloDaConversa } from '@frota/domain';
import type { ConversaResumo } from './api';

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export function filtrarConversas(lista: ConversaResumo[], termo: string): ConversaResumo[] {
  const t = normalizar(termo);
  return t ? lista.filter((c) => normalizar(c.titulo).includes(t)) : lista;
}

/** Põe (ou sobe) a conversa no topo, com o título da primeira pergunta se for nova. */
export function comConversaNoTopo(
  lista: ConversaResumo[],
  id: string,
  pergunta: string | undefined,
  agora: Date,
): ConversaResumo[] {
  const existente = lista.find((c) => c.id === id);
  const iso = agora.toISOString();
  const topo: ConversaResumo = existente
    ? { ...existente, atualizadoEm: iso }
    : { id, titulo: tituloDaConversa(pergunta ?? ''), criadoEm: iso, atualizadoEm: iso };
  return [topo, ...lista.filter((c) => c.id !== id)];
}

/** Query da tela com a conversa aberta (mantém o resto, como o filtro global). */
export function queryComConversa(atual: string, id: string | undefined): string {
  const q = new URLSearchParams(atual);
  if (id) q.set('conversa', id);
  else q.delete('conversa');
  const s = q.toString();
  return s ? `?${s}` : '';
}
