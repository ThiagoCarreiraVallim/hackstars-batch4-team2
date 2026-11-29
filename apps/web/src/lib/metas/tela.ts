// Dados das telas de metas e Nota da Frota: busca na API (com zod) e monta filtros e textos.
import type { FiltroSelect } from '@frota/ui';
import {
  ApiError,
  metasListaSchema,
  notaRespostaSchema,
  obterOpcoes,
  resultadoSchema,
  type IndicadoresApi,
  type Meta,
  type NotaResposta,
  type OpcoesFiltro,
  type ResultadoMetas,
} from './api';
import {
  consultaDaApi,
  lerFiltros,
  periodoDaApi,
  rotuloPeriodo,
  somarMeses,
  type Busca,
  type FiltrosTela,
} from './filtros';

export type Carga<T> = ({ ok: true } & T) | { ok: false; erro: string };

const mensagem = (e: unknown) =>
  e instanceof ApiError ? e.message : 'Não foi possível carregar os dados.';

/** Meses AAAA-MM de `de` a `ate`. */
export function mesesDoPeriodo(p: { de: string; ate: string }): string[] {
  const meses: string[] = [];
  for (let m = p.de; m <= p.ate && meses.length < 24; m = somarMeses(m, 1)) meses.push(m);
  return meses;
}

/**
 * Selects da FiltroBar da tela: só a cidade (das unidades das empresas escolhidas no topo).
 * Empresa, unidade e setor ficam no filtro global; com uma unidade escolhida, a cidade some.
 */
export function selectsDoFiltro(opcoes: OpcoesFiltro, f: FiltrosTela): FiltroSelect[] {
  if (f.filial) return [];
  const empresas = f.empresa?.split(',') ?? [];
  const filiais = opcoes.filiais.filter(
    (fl) => !empresas.length || (!!fl.empresaId && empresas.includes(fl.empresaId)),
  );
  const cidades = [...new Set(filiais.map((fl) => fl.cidade))].sort((a, b) => a.localeCompare(b));
  return [
    {
      chave: 'cidade',
      rotulo: 'Cidade',
      valor: f.cidade,
      opcoes: cidades.map((c) => ({ valor: c, rotulo: c })),
    },
  ];
}

export interface TelaMetas {
  filtros: FiltrosTela;
  periodo: { de: string; ate: string };
  rotuloPeriodo: string;
  meses: string[];
  opcoes: OpcoesFiltro;
  resultado: ResultadoMetas;
  metas: Meta[];
  /** Uma filial só no recorte: cards por departamento; senão, tabela por filial. */
  umaFilial: boolean;
}

export async function carregarTelaMetas(
  api: IndicadoresApi,
  busca: Busca,
  agora: Date,
): Promise<Carga<TelaMetas>> {
  const filtros = lerFiltros(busca);
  const periodo = periodoDaApi(filtros, agora);
  try {
    const [opcoes, resultado, metas] = await Promise.all([
      obterOpcoes(api),
      api.get('/metas/resultado', resultadoSchema, consultaDaApi(filtros, agora)),
      api.get('/metas', metasListaSchema, {}),
    ]);
    const filiais = new Set(resultado.linhas.map((l) => l.filialId));
    return {
      ok: true,
      filtros,
      periodo,
      rotuloPeriodo: rotuloPeriodo(periodo),
      meses: mesesDoPeriodo(periodo),
      opcoes,
      resultado,
      metas,
      umaFilial: !!filtros.filial || filiais.size === 1,
    };
  } catch (e) {
    return { ok: false, erro: mensagem(e) };
  }
}

export interface TelaNota {
  filtros: FiltrosTela;
  periodo: { de: string; ate: string };
  rotuloPeriodo: string;
  opcoes: OpcoesFiltro;
  /** Ranking por filial (sem o filtro de filial: a escolha só destaca). */
  ranking: NotaResposta;
  /** Por empresa ou mês a mês, conforme a visão. */
  grafico: NotaResposta;
}

export async function carregarTelaNota(
  api: IndicadoresApi,
  busca: Busca,
  agora: Date,
  visao: 'empresa' | 'mes',
): Promise<Carga<TelaNota>> {
  const filtros = lerFiltros(busca);
  const periodo = periodoDaApi(filtros, agora);
  const consulta = consultaDaApi(filtros, agora);
  try {
    const [opcoes, ranking, grafico] = await Promise.all([
      obterOpcoes(api),
      api.get('/painel/nota-frota', notaRespostaSchema, {
        ...consulta,
        filial_id: undefined,
        agrupar: 'filial',
      }),
      api.get('/painel/nota-frota', notaRespostaSchema, {
        ...consulta,
        ...(visao === 'empresa' ? { filial_id: undefined } : {}),
        agrupar: visao,
      }),
    ]);
    return {
      ok: true,
      filtros,
      periodo,
      rotuloPeriodo: rotuloPeriodo(periodo),
      opcoes,
      ranking,
      grafico,
    };
  } catch (e) {
    return { ok: false, erro: mensagem(e) };
  }
}
