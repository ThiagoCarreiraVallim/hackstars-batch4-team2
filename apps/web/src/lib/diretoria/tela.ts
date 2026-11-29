// Dados das telas da diretoria (Resumo e Ranking): busca na API (com zod).
import { ApiError, obterOpcoes, type IndicadoresApi, type OpcoesFiltro } from '../metas/api';
import {
  consultaDaApi,
  lerFiltros,
  periodoDaApi,
  rotuloPeriodo,
  type Busca,
  type FiltrosTela,
} from '../metas/filtros';
import type { Carga } from '../metas/tela';
import { rankingSchema, resumoSchema, type RankingDiretoria, type ResumoDiretoria } from './api';

export const MSG_SEM_PERFIL = 'Seu perfil não vê a visão da diretoria.';

const mensagem = (e: unknown) =>
  e instanceof ApiError ? e.message : 'Não foi possível carregar os dados.';

interface Base {
  filtros: FiltrosTela;
  periodo: { de: string; ate: string };
  rotuloPeriodo: string;
  opcoes: OpcoesFiltro;
}

export async function carregarResumo(
  api: IndicadoresApi,
  busca: Busca,
  agora: Date,
): Promise<Carga<Base & { resumo: ResumoDiretoria }>> {
  const filtros = lerFiltros(busca);
  const periodo = periodoDaApi(filtros, agora);
  try {
    const [opcoes, resumo] = await Promise.all([
      obterOpcoes(api),
      api.get(
        '/diretoria/resumo',
        resumoSchema,
        consultaDaApi(filtros, agora, { comDepartamento: false }),
      ),
    ]);
    return { ok: true, filtros, periodo, rotuloPeriodo: rotuloPeriodo(periodo), opcoes, resumo };
  } catch (e) {
    return { ok: false, erro: mensagem(e) };
  }
}

export async function carregarRanking(
  api: IndicadoresApi,
  busca: Busca,
  agora: Date,
): Promise<Carga<Base & { ranking: RankingDiretoria }>> {
  const filtros = lerFiltros(busca);
  const periodo = periodoDaApi(filtros, agora);
  try {
    const [opcoes, ranking] = await Promise.all([
      obterOpcoes(api),
      api.get(
        '/diretoria/ranking',
        rankingSchema,
        consultaDaApi(filtros, agora, { comDepartamento: false }),
      ),
    ]);
    return { ok: true, filtros, periodo, rotuloPeriodo: rotuloPeriodo(periodo), opcoes, ranking };
  } catch (e) {
    return { ok: false, erro: mensagem(e) };
  }
}

/** 3 melhores e 3 piores para o gráfico, com a nota e o excesso sobre a meta. */
export function melhoresEPiores(ranking: RankingDiretoria) {
  const n = ranking.itens.length;
  const melhores = ranking.itens.slice(0, 3);
  const piores = ranking.itens.slice(Math.max(3, n - 3));
  return [...melhores, ...piores].map((f) => ({
    filial: `${f.posicao}º ${f.cidade}`,
    nota: f.nota,
    excesso: f.excessoMetaReais,
  }));
}
