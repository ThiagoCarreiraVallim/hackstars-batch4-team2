// Tela do fechamento mensal (F05): GET /fechamentos (zod, snake_case → camelCase), filtros da
// URL e rótulos. Fechar e reabrir ficam em ./acoes.ts.
import type { Tom } from '@frota/ui';
import { z } from 'zod';
import { unidadesDasEmpresas, type UnidadeOpcao } from '../filtro-global/cascata';
import { lerFiltroGlobal, type FiltroGlobal } from '../filtro-global/estado';
import { ApiError, type IndicadoresApi } from '../metas/api';
import { mesAtualMt, somarMeses } from '../metas/filtros';

export const SITUACOES = ['coletando', 'em_revisao', 'pronto', 'assinado', 'enviado'] as const;
export type SituacaoFechamento = (typeof SITUACOES)[number];

export const SITUACAO_FECHAMENTO: Record<SituacaoFechamento, { rotulo: string; tom: Tom }> = {
  coletando: { rotulo: 'Sem dados', tom: 'neutro' },
  em_revisao: { rotulo: 'Em revisão', tom: 'atencao' },
  pronto: { rotulo: 'Pronto para fechar', tom: 'info' },
  assinado: { rotulo: 'Fechado', tom: 'sucesso' },
  enviado: { rotulo: 'Enviado', tom: 'sucesso' },
};

const pendenciaSchema = z.object({
  tipo: z.string(),
  descricao: z.string(),
  valor: z.number().optional(),
});
export type Pendencia = z.output<typeof pendenciaSchema>;

export const linhaFechamentoSchema = z
  .object({
    filial_id: z.string(),
    filial: z.string(),
    nome: z.string(),
    empresa: z.string().nullable(),
    situacao: z.enum(SITUACOES),
    total_prime: z.number(),
    total_faturas: z.number(),
    total_notas: z.number(),
    total: z.number(),
    abastecimentos: z.number(),
    pendencias: z.array(pendenciaSchema),
    sha256: z.string().nullable(),
    hash_confere: z.boolean().nullable(),
    assinado_por: z.string().nullable(),
    assinado_em: z.string().nullable(),
    reaberto: z.boolean(),
  })
  .transform((l) => ({
    filialId: l.filial_id,
    filial: l.filial,
    nome: l.nome,
    empresa: l.empresa,
    situacao: l.situacao,
    totalPrime: l.total_prime,
    totalFaturas: l.total_faturas,
    totalNotas: l.total_notas,
    total: l.total,
    abastecimentos: l.abastecimentos,
    pendencias: l.pendencias,
    sha256: l.sha256,
    hashConfere: l.hash_confere,
    assinadoPor: l.assinado_por,
    assinadoEm: l.assinado_em ? new Date(l.assinado_em) : null,
    reaberto: l.reaberto,
  }));
export type LinhaFechamento = z.output<typeof linhaFechamentoSchema>;

export const fechamentoSchema = z
  .object({
    mes: z.string(),
    resumo: z.object({
      filiais: z.number(),
      por_situacao: z.record(z.enum(SITUACOES), z.number()),
      pendencias: z.number(),
      total: z.number(),
    }),
    filiais: z.array(linhaFechamentoSchema),
  })
  .transform((f) => ({
    mes: f.mes,
    resumo: {
      filiais: f.resumo.filiais,
      porSituacao: f.resumo.por_situacao,
      pendencias: f.resumo.pendencias,
      total: f.resumo.total,
    },
    filiais: f.filiais,
  }));
export type Fechamento = z.output<typeof fechamentoSchema>;

export type Busca = Record<string, string | string[] | undefined>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

export interface FiltrosFechamento {
  mes: string;
  /** Filial aberta no painel lateral (`?selecionada=`); não é filtro, só a escolha na tabela. */
  selecionada?: string;
  /** Filtro global do topo (empresa e unidade recortam a tabela; setor não se aplica). */
  global?: FiltroGlobal;
}

/** Padrão: o mês anterior (o que está em fechamento). */
export function lerFiltros(busca: Busca, agora: Date): FiltrosFechamento {
  const mes = um(busca.mes);
  return {
    mes: mes && MES.test(mes) ? mes : somarMeses(mesAtualMt(agora), -1),
    selecionada: um(busca.selecionada),
    global: lerFiltroGlobal(busca),
  };
}

/**
 * Recorta o mês pelo filtro global: a unidade escolhida ou as unidades das empresas escolhidas
 * (GET /fechamentos traz a área toda da sessão). O resumo é refeito com as filiais que ficam,
 * na mesma conta da API.
 */
export function recortarFechamento(
  dados: Fechamento,
  global: FiltroGlobal,
  unidades: readonly UnidadeOpcao[],
): Fechamento {
  if (!global.filialId && !global.empresas.length) return dados;
  const ids = new Set(
    global.filialId
      ? [global.filialId]
      : unidadesDasEmpresas(unidades, global.empresas).map((u) => u.id),
  );
  const filiais = dados.filiais.filter((l) => ids.has(l.filialId));
  const porSituacao = Object.fromEntries(SITUACOES.map((s) => [s, 0])) as Record<
    SituacaoFechamento,
    number
  >;
  for (const l of filiais) porSituacao[l.situacao] += 1;
  return {
    ...dados,
    resumo: {
      filiais: filiais.length,
      porSituacao,
      pendencias: filiais.reduce((t, l) => t + l.pendencias.length, 0),
      total: Math.round(filiais.reduce((t, l) => t + l.total, 0) * 100) / 100,
    },
    filiais,
  };
}

/** Os últimos `n` meses fechados ou em fechamento (o anterior primeiro), mais o atual. */
export function mesesDoSeletor(agora: Date, n = 6): string[] {
  const atual = mesAtualMt(agora);
  return Array.from({ length: n + 1 }, (_, i) => somarMeses(atual, -i));
}

export type Carga<T> = ({ ok: true } & T) | { ok: false; erro: string };

export async function carregarFechamento(
  api: IndicadoresApi,
  f: FiltrosFechamento,
): Promise<Carga<{ dados: Fechamento }>> {
  try {
    return { ok: true, dados: await api.get('/fechamentos', fechamentoSchema, { mes: f.mes }) };
  } catch (e) {
    return {
      ok: false,
      erro: e instanceof ApiError ? e.message : 'Não foi possível carregar o fechamento.',
    };
  }
}

/** Filial escolhida na URL; senão a primeira que pede atenção (pendência ou pronta). */
export function filialSelecionada(
  filiais: LinhaFechamento[],
  id: string | undefined,
): LinhaFechamento | null {
  return (
    filiais.find((f) => f.filialId === id) ??
    filiais.find((f) => f.situacao === 'em_revisao') ??
    filiais.find((f) => f.situacao === 'pronto') ??
    filiais[0] ??
    null
  );
}

/** Primeiros 12 caracteres do SHA-256, para caber na tela. */
export function hashCurto(hex: string): string {
  return `${hex.slice(0, 6)}…${hex.slice(-6)}`;
}
