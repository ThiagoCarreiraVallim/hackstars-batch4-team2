// Dados das telas /dashboards no servidor. Cada falha vira mensagem da própria parte: o
// dashboard que abriu mostra a grade mesmo se as consultas falharem (com o botão Atualizar).
import { nomesDasOpcoes } from '../assistente/tela';
import type { NomesRecorte } from '../assistente/destino';
import type { OpcoesFiltroGlobal } from '../filtro-global/cascata';
import {
  ApiError,
  type DadosDashboard,
  type Dashboard,
  type DashboardResumo,
  type DashboardsApi,
  type FiltrosApi,
} from './api';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const MSG_LISTA = 'Não deu para carregar seus dashboards agora.';
export const MSG_NAO_ACHOU = 'Dashboard não encontrado.';
export const MSG_DADOS = 'Não deu para atualizar os dados agora. Tente de novo.';

function mensagem(erro: unknown, padrao: string): string {
  if (erro instanceof ApiError && erro.status === 404) return MSG_NAO_ACHOU;
  if (erro instanceof ApiError && erro.status < 500 && erro.message) return erro.message;
  return padrao;
}

export async function carregarLista(
  api: Pick<DashboardsApi, 'listar'>,
): Promise<{ dashboards: DashboardResumo[]; erro: string | null }> {
  try {
    return { dashboards: await api.listar(), erro: null };
  } catch (e) {
    return { dashboards: [], erro: mensagem(e, MSG_LISTA) };
  }
}

export type TelaDashboard =
  | { ok: false; erro: string }
  | {
      ok: true;
      dashboard: Dashboard;
      dados: DadosDashboard | null;
      erroDados: string | null;
      nomes: NomesRecorte;
    };

/** O dashboard, as consultas de agora (com os filtros de quem vê) e os nomes do filtro global. */
export async function carregarDashboard(
  api: Pick<DashboardsApi, 'obter' | 'dados'>,
  id: string,
  filtros: FiltrosApi,
  opcoes: () => Promise<OpcoesFiltroGlobal>,
): Promise<TelaDashboard> {
  if (!UUID.test(id)) return { ok: false, erro: MSG_NAO_ACHOU };
  const [dashboard, dados, filtro] = await Promise.allSettled([
    api.obter(id),
    api.dados(id, filtros),
    opcoes(),
  ]);
  if (dashboard.status === 'rejected') {
    return { ok: false, erro: mensagem(dashboard.reason, 'Não deu para abrir o dashboard agora.') };
  }
  return {
    ok: true,
    dashboard: dashboard.value,
    dados: dados.status === 'fulfilled' ? dados.value : null,
    erroDados: dados.status === 'rejected' ? mensagem(dados.reason, MSG_DADOS) : null,
    nomes: nomesDasOpcoes(filtro.status === 'fulfilled' ? filtro.value : null),
  };
}

/** "Atualizado às 14:05" (fuso de Cuiabá). */
export function rotuloAtualizacao(iso: string | undefined): string | null {
  if (!iso) return null;
  const hora = new Date(iso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Cuiaba',
  });
  return `Dados de agora · atualizado às ${hora}`;
}
