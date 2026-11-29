// "Preços da rede" (#91): lê GET /postos/precos-rede (preço vigente de cada posto, resumido
// por cidade e produto) e recorta pelos filtros da URL. Resposta validada com zod (R7).
import { ORIGENS_PRECO, PRODUTOS_POSTO, type ProdutoPosto } from '@frota/domain';
import { z } from 'zod';
import { ApiError, type IndicadoresApi } from '../metas/api';
import type { Carga } from '../metas/tela';

export const PRODUTO_ROTULOS: Record<ProdutoPosto, string> = {
  gasolina: 'Gasolina',
  etanol: 'Etanol',
  diesel: 'Diesel',
  diesel_s10: 'Diesel S10',
};

export const precoRedeSchema = z
  .object({
    cidade: z.string().nullable(),
    uf: z.string().nullable(),
    produto: z.enum(PRODUTOS_POSTO),
    postos: z.number().int(),
    menor_preco: z.number(),
    maior_preco: z.number(),
    media_preco: z.number(),
    mais_barato: z.object({
      id: z.string(),
      nome: z.string(),
      preco: z.number(),
      origem: z.enum(ORIGENS_PRECO),
    }),
    manuais: z.number().int(),
    coletado_em: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    atualizado_em: z.coerce.date(),
  })
  .transform((p) => ({
    cidade: p.cidade,
    uf: p.uf,
    produto: p.produto,
    postos: p.postos,
    menorPreco: p.menor_preco,
    maiorPreco: p.maior_preco,
    mediaPreco: p.media_preco,
    maisBarato: p.mais_barato,
    manuais: p.manuais,
    coletadoEm: p.coletado_em,
    atualizadoEm: p.atualizado_em,
  }));
export type PrecoRede = z.output<typeof precoRedeSchema>;

export interface FiltroPrecos {
  produto?: string;
  cidade?: string;
}

export interface TelaPrecos {
  linhas: PrecoRede[];
  /** Cidades com preço (para o filtro), em ordem alfabética. */
  cidades: string[];
  /** Coleta mais recente entre todas as linhas (AAAA-MM-DD). */
  ultimaColeta: string | null;
  /** Há dados na rede, mesmo que o filtro esconda tudo. */
  temDados: boolean;
}

/** "2026-11-28" → "28/11/2026" (sem passar por Date: coluna `date`, sem fuso). */
export function diaBr(dia: string): string {
  const [a, m, d] = dia.split('-');
  return `${d}/${m}/${a}`;
}

export function recortar(todas: PrecoRede[], f: FiltroPrecos): TelaPrecos {
  const produto = PRODUTOS_POSTO.find((p) => p === f.produto);
  const cidades = [...new Set(todas.flatMap((l) => (l.cidade ? [l.cidade] : [])))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR'),
  );
  const cidade = cidades.find((c) => c === f.cidade);
  const linhas = todas.filter(
    (l) => (!produto || l.produto === produto) && (!cidade || l.cidade === cidade),
  );
  const ultimaColeta = todas.reduce<string | null>(
    (m, l) => (m === null || l.coletadoEm > m ? l.coletadoEm : m),
    null,
  );
  return { linhas, cidades, ultimaColeta, temDados: todas.length > 0 };
}

export async function carregarPrecosRede(
  api: IndicadoresApi,
  filtro: FiltroPrecos,
): Promise<Carga<TelaPrecos>> {
  try {
    const todas = await api.get('/postos/precos-rede', z.array(precoRedeSchema));
    return { ok: true, ...recortar(todas, filtro) };
  } catch (e) {
    return {
      ok: false,
      erro: e instanceof ApiError ? e.message : 'Não foi possível carregar os preços da rede.',
    };
  }
}
