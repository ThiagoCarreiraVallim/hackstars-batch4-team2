// Respostas de GET /diretoria/resumo e /diretoria/ranking (snake_case → camelCase), com zod.
import { z } from 'zod';
import { origemSchema } from '../metas/api';

const filialRanking = z
  .object({
    posicao: z.number().int(),
    filial_id: z.string(),
    filial: z.string(),
    cidade: z.string(),
    empresa_id: z.string().nullable(),
    empresa: z.string().nullable(),
    nota: z.number(),
    faixa: z.string(),
    gasto: z.number(),
    excesso_meta_reais: z.number(),
  })
  .transform((f) => ({
    posicao: f.posicao,
    filialId: f.filial_id,
    filial: f.filial,
    cidade: f.cidade,
    empresaId: f.empresa_id,
    empresa: f.empresa ?? 'Sem empresa',
    nota: f.nota,
    faixa: f.faixa,
    gasto: f.gasto,
    excessoMetaReais: f.excesso_meta_reais,
  }));
export type FilialRanking = z.output<typeof filialRanking>;

export const resumoSchema = z
  .object({
    gasto_total: z.number(),
    gasto_periodo_anterior: z.number(),
    variacao_pct: z.number().nullable(),
    excesso_meta_reais: z.number(),
    nota_media: z.number().nullable(),
    filiais: z.number().int(),
    gasto_mensal: z.array(
      z.object({
        mes: z.string(),
        combustivel: z.number(),
        manutencao: z.number(),
        locacao: z.number(),
      }),
    ),
    por_empresa: z.array(
      z.object({
        empresa_id: z.string().nullable(),
        empresa: z.string(),
        filiais: z.number().int(),
        gasto: z.number(),
        excesso_meta_reais: z.number(),
        nota_media: z.number(),
      }),
    ),
    melhores: z.array(filialRanking),
    piores: z.array(filialRanking),
    onde_economizar: z.array(
      z.object({
        filial_id: z.string(),
        filial: z.string(),
        empresa: z.string().nullable(),
        combustivel_pct: z.number().nullable(),
        manutencao_pct: z.number().nullable(),
        excesso_meta_reais: z.number(),
      }),
    ),
    origem: origemSchema,
    simulado: z.boolean().default(false),
  })
  .transform((r) => ({
    gastoTotal: r.gasto_total,
    gastoPeriodoAnterior: r.gasto_periodo_anterior,
    variacaoPct: r.variacao_pct,
    excessoMetaReais: r.excesso_meta_reais,
    notaMedia: r.nota_media,
    filiais: r.filiais,
    gastoMensal: r.gasto_mensal,
    porEmpresa: r.por_empresa.map((e) => ({
      empresaId: e.empresa_id,
      empresa: e.empresa,
      filiais: e.filiais,
      gasto: e.gasto,
      excessoMetaReais: e.excesso_meta_reais,
      notaMedia: e.nota_media,
    })),
    melhores: r.melhores,
    piores: r.piores,
    ondeEconomizar: r.onde_economizar.map((o) => ({
      filialId: o.filial_id,
      filial: o.filial,
      empresa: o.empresa,
      combustivelPct: o.combustivel_pct,
      manutencaoPct: o.manutencao_pct,
      excessoMetaReais: o.excesso_meta_reais,
    })),
    origem: r.origem,
    simulado: r.simulado,
  }));
export type ResumoDiretoria = z.output<typeof resumoSchema>;

export const rankingSchema = z
  .object({ itens: z.array(filialRanking), diferenca_melhor_pior: z.number().nullable() })
  .transform((r) => ({ itens: r.itens, diferencaMelhorPior: r.diferenca_melhor_pior }));
export type RankingDiretoria = z.output<typeof rankingSchema>;
