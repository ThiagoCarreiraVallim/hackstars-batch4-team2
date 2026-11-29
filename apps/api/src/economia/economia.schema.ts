// GET /indicadores/economia (F11): economia potencial abastecendo nos postos mais baratos da
// rede. Filtros iguais aos do C3 (`de`, `ate`, `empresa`, `filial_id`, `departamento`); a issue
// #69 chama filial de `unidade` e departamento de `setor`, e os dois nomes valem.
// Resposta só com agregados: nada de pessoa, placa ou cartão.
import { PRODUTOS_POSTO } from '@frota/domain';
import { z } from 'zod';

const mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use o formato AAAA-MM.');

/** `a,b` ou `empresa=a&empresa=b` (ou `empresa[]=a`) viram lista. */
const listaUuid = z.preprocess(
  (v) => {
    if (v === undefined || v === null || v === '') return undefined;
    const itens = (Array.isArray(v) ? v : [v])
      .flatMap((x) => String(x).split(','))
      .map((s) => s.trim())
      .filter(Boolean);
    return itens.length ? itens : undefined;
  },
  z.array(z.uuid('empresa deve ser uma lista de UUID separada por vírgula.')).max(50).optional(),
);

/** Meses entre dois AAAA-MM, contando os dois (2031-01..2031-03 = 3). */
export function mesesEntre(de: string, ate: string): number {
  const [a1, m1] = de.split('-').map(Number) as [number, number];
  const [a2, m2] = ate.split('-').map(Number) as [number, number];
  return (a2 - a1) * 12 + (m2 - m1) + 1;
}

export const MAX_MESES = 24;

export const filtrosEconomiaSchema = z
  .object({
    /** Primeiro mês (AAAA-MM, fuso de Cuiabá). */
    de: mes,
    /** Último mês (AAAA-MM), incluído. */
    ate: mes,
    empresa: listaUuid,
    filialId: z.uuid().optional(),
    /** Sinônimo de `filial_id`. */
    unidade: z.uuid().optional(),
    departamento: z.uuid().optional(),
    /** Sinônimo de `departamento`. */
    setor: z.uuid().optional(),
  })
  .refine((v) => v.de <= v.ate, { message: 'de deve ser anterior ou igual a ate.', path: ['ate'] })
  .refine((v) => v.de > v.ate || mesesEntre(v.de, v.ate) <= MAX_MESES, {
    message: `O período pode ter no máximo ${MAX_MESES} meses.`,
    path: ['ate'],
  });
export type FiltrosEconomia = z.output<typeof filtrosEconomiaSchema>;

const dinheiro = z.number();

export const economiaRespostaSchema = z.object({
  de: mes,
  ate: mes,
  /** Mês da tabela por cidade (último mês fechado do período). */
  mesCidade: mes,
  kpis: z.object({
    gasto: dinheiro,
    economiaConservadora: dinheiro,
    economiaMaxima: dinheiro,
    percentualConservadora: z.number(),
    percentualMaxima: z.number(),
  }),
  porMes: z.array(
    z.object({
      mes,
      empresa: z.string(),
      gasto: dinheiro,
      litros: z.number(),
      economiaConservadora: dinheiro,
      economiaMaxima: dinheiro,
    }),
  ),
  porCidade: z.array(
    z.object({
      cidade: z.string(),
      combustivel: z.enum(PRODUTOS_POSTO),
      litrosMes: z.number(),
      precoMedioPago: z.number(),
      menorPrecoHoje: z.number().nullable(),
      postoMaisBarato: z.string().nullable(),
      economiaMes: dinheiro.nullable(),
    }),
  ),
  cobertura: z.object({
    abastecimentosComReferencia: z.number().int(),
    total: z.number().int(),
  }),
});
export type EconomiaResposta = z.output<typeof economiaRespostaSchema>;
