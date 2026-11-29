// DTOs dos postos da rede do Prime e dos preços informados por eles ("Preços da Rede").
// Posto é empresa: CNPJ, endereço e telefone saem como vieram (não é dado pessoal).
import {
  ORIGENS_DADO,
  ORIGENS_PRECO,
  PRODUTOS_POSTO,
  SELOS_POSTO,
  postoSchema,
  precoLitroSchema,
  type ProdutoPosto,
} from '@frota/domain';
import { z } from 'zod';
import { paginacao } from '../comum/consulta';

export const filtrosPostosSchema = z.object({
  /** Trecho do nome da cidade (sem diferença de caixa). */
  cidade: z.string().trim().min(1).max(80).optional(),
  /** Trecho do nome, razão social ou CNPJ. */
  busca: z.string().trim().min(1).max(80).optional(),
  /** Só postos com preço para este produto (e ordena pelo mais barato). */
  produto: z.enum(PRODUTOS_POSTO).optional(),
  ...paginacao,
});
export type FiltrosPostos = z.output<typeof filtrosPostosSchema>;

/** GET /postos/precos-rede: filtros opcionais da tabela por cidade e produto. */
export const filtrosPrecosRedeSchema = z.object({
  /** Trecho do nome da cidade (sem diferença de caixa). */
  cidade: z.string().trim().min(1).max(80).optional(),
  produto: z.enum(PRODUTOS_POSTO).optional(),
});
export type FiltrosPrecosRede = z.output<typeof filtrosPrecosRedeSchema>;

export const precoRedeRespostaSchema = z.object({
  cidade: z.string().nullable(),
  uf: z.string().nullable(),
  produto: z.enum(PRODUTOS_POSTO),
  postos: z.number().int(),
  menorPreco: z.number(),
  maiorPreco: z.number(),
  mediaPreco: z.number(),
  maisBarato: z.object({
    id: z.uuid(),
    nome: z.string(),
    preco: z.number(),
    origem: z.enum(ORIGENS_PRECO),
  }),
  manuais: z.number().int(),
  /** Dia da coleta mais recente do grupo (AAAA-MM-DD). */
  coletadoEm: z.string(),
  atualizadoEm: z.date(),
});
export type PrecoRedeResposta = z.output<typeof precoRedeRespostaSchema>;

export const precoAtualSchema = z.object({
  produto: z.enum(PRODUTOS_POSTO),
  preco: z.number(),
  /** Quando o posto informou o preço ao Prime, ou quando a gestão corrigiu (manual). */
  atualizadoEm: z.date(),
  /** `manual` = corrigido no Cadastro; `rpa` = RPA do Prime ou seed (provisório na tela). */
  origem: z.enum(ORIGENS_PRECO),
});
export type PrecoAtual = z.output<typeof precoAtualSchema>;

export const postoRespostaSchema = postoSchema.extend({
  situacaoRede: z.string().nullable(),
  /** Distância da rota em km (Cadastro). */
  distanciaKm: z.number().nullable(),
  selo: z.enum(SELOS_POSTO).nullable(),
  /** Preço vigente de cada produto: o registro mais recente, manual ou do RPA. */
  precos: z.array(precoAtualSchema),
  /** Transações nossas neste posto (total no histórico). */
  abastecimentos: z.number().int(),
  origemDado: z.enum(ORIGENS_DADO),
  simulado: z.boolean(),
});
export type PostoResposta = z.output<typeof postoRespostaSchema>;

/**
 * Chaves de `precos` depois do ZodPipe (snake_case → camelCase): `diesel_s10` chega como
 * `dieselS10`. No JSON continua `diesel_s10`.
 */
export const CHAVE_PRODUTO = {
  gasolina: 'gasolina',
  etanol: 'etanol',
  diesel: 'diesel',
  dieselS10: 'diesel_s10',
} as const satisfies Record<string, ProdutoPosto>;

export const corrigirPostoSchema = z
  .object({
    nome: z.string().trim().min(1).max(120),
    endereco: z.string().trim().min(1).max(200).nullable(),
    distanciaKm: z.number().min(0).max(5000).nullable(),
    selo: z.enum(SELOS_POSTO).nullable(),
    /** Preço do litro em R$ (> 0 e < 20); cada um vira uma linha manual em precos_postos. */
    precos: z
      .object({
        gasolina: precoLitroSchema,
        etanol: precoLitroSchema,
        diesel: precoLitroSchema,
        dieselS10: precoLitroSchema,
      })
      .partial()
      .strict(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo.');
export type CorrigirPosto = z.output<typeof corrigirPostoSchema>;

export interface PrecoManual {
  produto: ProdutoPosto;
  preco: number;
}

/** `{ dieselS10: 6.1 }` → `[{ produto: 'diesel_s10', preco: 6.1 }]`. */
export function precosManuais(precos: CorrigirPosto['precos']): PrecoManual[] {
  return Object.entries(precos ?? {}).flatMap(([chave, preco]) =>
    preco === undefined
      ? []
      : [{ produto: CHAVE_PRODUTO[chave as keyof typeof CHAVE_PRODUTO], preco }],
  );
}
