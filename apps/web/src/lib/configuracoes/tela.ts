// Dados de cada aba de /configuracoes, lidos da API (#91). Sem fixtures: o que não tem rota
// não aparece na tela.
import { z } from 'zod';
import { ApiError, type IndicadoresApi } from '../metas/api';
import type { Carga } from '../metas/tela';
import {
  listaTanquesVeiculosSchema,
  modeloChecklistSchema,
  regraSchema,
  subunidadeSchema,
  tanqueSchema,
  versaoChecklistSchema,
  TIPOS_SUBUNIDADE_TELA,
  type ListaTanques,
  type ModeloChecklist,
  type Regra,
  type Subunidade,
  type Tanque,
  type TipoSubunidadeTela,
  type VersaoChecklist,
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
  /** Capacidade por veículo (F14), paginada e com a busca da URL. */
  tanquesVeiculos: TanquesVeiculos;
}

export const POR_PAGINA_TANQUES = 40;

export type TanquesVeiculos = ListaTanques & { pagina: number; paginas: number; busca?: string };

export interface BuscaTanques {
  busca?: string;
  pagina?: string;
}

export function lerBuscaTanques(b: BuscaTanques): { busca?: string; pagina: number } {
  const busca = b.busca?.trim().slice(0, 50) || undefined;
  const n = Number(b.pagina);
  return { busca, pagina: Number.isInteger(n) && n > 0 ? n : 1 };
}

/** Link de outra página dos tanques por veículo, mantendo a busca (a aba padrão é regras). */
export function hrefTanques(busca: string | undefined, pagina: number): string {
  const q = new URLSearchParams();
  if (busca) q.set('busca', busca);
  if (pagina > 1) q.set('pagina', String(pagina));
  const texto = q.toString();
  return texto ? `/configuracoes?${texto}` : '/configuracoes';
}

const mensagem = (e: unknown) =>
  e instanceof ApiError ? e.message : 'Não foi possível carregar os dados.';

/** Regras ativas: a geral mais recente (maior versão) e as específicas. */
export function separarRegras(regras: Regra[]): Pick<DadosRegras, 'geral' | 'especificas'> {
  const gerais = regras.filter((r) => r.escopo === 'geral').sort((a, b) => b.versao - a.versao);
  return { geral: gerais[0] ?? null, especificas: regras.filter((r) => r.escopo !== 'geral') };
}

export async function carregarRegras(
  api: IndicadoresApi,
  b: BuscaTanques = {},
): Promise<Carga<DadosRegras>> {
  const { busca, pagina } = lerBuscaTanques(b);
  try {
    const [regras, tanques, lista] = await Promise.all([
      api.get('/regras-abastecimento', z.array(regraSchema), { ativo: 'true' }),
      api.get('/tanques-modelo', z.array(tanqueSchema)),
      api.get('/regras-abastecimento/tanques-veiculos', listaTanquesVeiculosSchema, {
        busca,
        pagina: String(pagina),
        por_pagina: String(POR_PAGINA_TANQUES),
      }),
    ]);
    const tanquesVeiculos: TanquesVeiculos = {
      ...lista,
      pagina,
      busca,
      paginas: Math.max(1, Math.ceil(lista.total / POR_PAGINA_TANQUES)),
    };
    const ordenados = [...tanques].sort(
      (a, b) =>
        a.marca.localeCompare(b.marca, 'pt-BR') || a.modelo.localeCompare(b.modelo, 'pt-BR'),
    );
    return { ok: true, ...separarRegras(regras), tanques: ordenados, tanquesVeiculos };
  } catch (e) {
    return { ok: false, erro: mensagem(e) };
  }
}

/**
 * Modelo vigente para editar (com o que está desligado) e o histórico de versões; null = a API
 * não tem modelo ativo (404). Sem histórico (erro) a edição continua.
 */
export async function carregarChecklist(
  api: IndicadoresApi,
): Promise<Carga<{ modelo: ModeloChecklist | null; versoes: VersaoChecklist[] }>> {
  let modelo: ModeloChecklist;
  try {
    modelo = await api.get('/checklist-modelos/configuracao', modeloChecklistSchema);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return { ok: true, modelo: null, versoes: [] };
    return { ok: false, erro: mensagem(e) };
  }
  const versoes = await api
    .get(
      `/checklist-modelos/${encodeURIComponent(modelo.codigo)}/versoes`,
      z.array(versaoChecklistSchema),
    )
    .catch(() => []);
  return { ok: true, modelo, versoes };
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
