// Dados da tela /assistente no servidor: lista de conversas, a conversa da URL e os nomes do
// filtro global (para o recorte dos cartões). Cada falha vira mensagem da própria parte: a lista
// que não carrega não impede de conversar.
import type { OpcoesFiltroGlobal } from '../filtro-global/cascata';
import { ApiError, type AssistenteApi, type ConversaAssistente, type ConversaResumo } from './api';
import type { NomesRecorte } from './destino';

export interface TelaAssistente {
  conversas: ConversaResumo[];
  erroLista: string | null;
  conversa: ConversaAssistente | null;
  erroConversa: string | null;
  nomes: NomesRecorte;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const MSG_LISTA = 'Não deu para carregar suas conversas agora.';
export const MSG_NAO_ACHOU = 'Conversa não encontrada.';

function mensagem(erro: unknown, padrao: string): string {
  if (erro instanceof ApiError && erro.status === 404) return MSG_NAO_ACHOU;
  if (erro instanceof ApiError && erro.status < 500 && erro.message) return erro.message;
  return padrao;
}

export function nomesDasOpcoes(o: OpcoesFiltroGlobal | null): NomesRecorte {
  const mapa = (l: { id: string; nome: string }[] | undefined) =>
    Object.fromEntries((l ?? []).map((i) => [i.id, i.nome]));
  return { empresas: mapa(o?.empresas), unidades: mapa(o?.unidades), setores: mapa(o?.setores) };
}

export async function carregarTelaAssistente(
  api: Pick<AssistenteApi, 'listar' | 'conversa'>,
  conversaId: string | undefined,
  opcoes: () => Promise<OpcoesFiltroGlobal>,
): Promise<TelaAssistente> {
  const id = conversaId && UUID.test(conversaId) ? conversaId : undefined;
  const [lista, conversa, filtro] = await Promise.allSettled([
    api.listar(),
    id ? api.conversa(id) : Promise.resolve(null),
    opcoes(),
  ]);
  return {
    conversas: lista.status === 'fulfilled' ? lista.value : [],
    erroLista: lista.status === 'rejected' ? mensagem(lista.reason, MSG_LISTA) : null,
    conversa: conversa.status === 'fulfilled' ? conversa.value : null,
    erroConversa:
      conversa.status === 'rejected'
        ? mensagem(conversa.reason, 'Não deu para abrir esta conversa agora.')
        : conversaId && !id
          ? MSG_NAO_ACHOU
          : null,
    nomes: nomesDasOpcoes(filtro.status === 'fulfilled' ? filtro.value : null),
  };
}
