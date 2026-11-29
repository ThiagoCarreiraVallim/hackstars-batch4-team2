// Dados de cada aba de /configuracoes, lidos da API (#91). Sem fixtures: o que não tem rota
// não aparece na tela.
import { z } from 'zod';
import { ApiError, type IndicadoresApi } from '../metas/api';
import type { Carga } from '../metas/tela';
import {
  modeloChecklistSchema,
  regraSchema,
  subunidadeSchema,
  tanqueSchema,
  TIPOS_SUBUNIDADE_TELA,
  type ModeloChecklist,
  type Regra,
  type Subunidade,
  type Tanque,
  type TipoSubunidadeTela,
} from './api';

export const ABAS_CONFIGURACOES = ['regras', 'checklist', 'subunidades'] as const;
export type AbaConfiguracoes = (typeof ABAS_CONFIGURACOES)[number];

export function lerAba(valor: string | undefined): AbaConfiguracoes {
  return ABAS_CONFIGURACOES.find((a) => a === valor) ?? 'regras';
}

export function lerTipo(valor: string | undefined): TipoSubunidadeTela {
  return TIPOS_SUBUNIDADE_TELA.find((t) => t === valor) ?? 'centro_custo';
}

export interface DadosRegras {
  /** A regra geral ativa (vale quando não há regra da filial ou do veículo). */
  geral: Regra | null;
  /** Regras ativas por filial ou veículo, que mudam a geral para aquele alvo. */
  especificas: Regra[];
  tanques: Tanque[];
}

const mensagem = (e: unknown) =>
  e instanceof ApiError ? e.message : 'Não foi possível carregar os dados.';

/** Regras ativas: a geral mais recente (maior versão) e as específicas. */
export function separarRegras(regras: Regra[]): Pick<DadosRegras, 'geral' | 'especificas'> {
  const gerais = regras.filter((r) => r.escopo === 'geral').sort((a, b) => b.versao - a.versao);
  return { geral: gerais[0] ?? null, especificas: regras.filter((r) => r.escopo !== 'geral') };
}

export async function carregarRegras(api: IndicadoresApi): Promise<Carga<DadosRegras>> {
  try {
    const [regras, tanques] = await Promise.all([
      api.get('/regras-abastecimento', z.array(regraSchema), { ativo: 'true' }),
      api.get('/tanques-modelo', z.array(tanqueSchema)),
    ]);
    const ordenados = [...tanques].sort(
      (a, b) =>
        a.marca.localeCompare(b.marca, 'pt-BR') || a.modelo.localeCompare(b.modelo, 'pt-BR'),
    );
    return { ok: true, ...separarRegras(regras), tanques: ordenados };
  } catch (e) {
    return { ok: false, erro: mensagem(e) };
  }
}

/** Modelo vigente; null = a API não tem modelo ativo (404). */
export async function carregarChecklist(
  api: IndicadoresApi,
): Promise<Carga<{ modelo: ModeloChecklist | null }>> {
  try {
    return { ok: true, modelo: await api.get('/checklist-modelos/vigente', modeloChecklistSchema) };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return { ok: true, modelo: null };
    return { ok: false, erro: mensagem(e) };
  }
}

export async function carregarSubunidades(
  api: IndicadoresApi,
  tipo: TipoSubunidadeTela,
): Promise<Carga<{ subunidades: Subunidade[] }>> {
  try {
    const lista = await api.get('/subunidades', z.array(subunidadeSchema), { tipo });
    return {
      ok: true,
      subunidades: [...lista].sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR')),
    };
  } catch (e) {
    return { ok: false, erro: mensagem(e) };
  }
}
