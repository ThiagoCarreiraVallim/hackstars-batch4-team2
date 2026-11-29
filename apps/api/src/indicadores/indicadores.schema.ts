// Contrato C3 (indicadores agregados): filtros da query e linhas da resposta.
import { z } from 'zod';

export const DIMENSOES_GASTOS = [
  'mes',
  'empresa',
  'cidade',
  'filial',
  'departamento',
  'categoria',
  'combustivel',
  'frota',
] as const;
export const DIMENSOES_BLOQUEIOS = [
  'mes',
  'empresa',
  'cidade',
  'filial',
  'departamento',
  'regra',
  'veiculo',
  'condutor',
] as const;
export type DimensaoGasto = (typeof DIMENSOES_GASTOS)[number];
export type DimensaoBloqueio = (typeof DIMENSOES_BLOQUEIOS)[number];

export const CATEGORIAS_GASTO = ['combustivel', 'manutencao', 'locacao'] as const;
export type CategoriaGasto = (typeof CATEGORIAS_GASTO)[number];
export type Frota = 'propria' | 'locada';
export type OrigemCusto = 'planilha' | 'simulado';

/** Máximo de meses num pedido (de…ate inclusive). */
export const MAX_MESES = 24;

const mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use o formato AAAA-MM.');

/** "a,b,c" → lista sem vazios. */
const lista = (v: string) =>
  v
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

const listaUuid = z
  .string()
  .refine((v) => lista(v).length > 0 && lista(v).every((t) => z.uuid().safeParse(t).success), {
    message: 'Use uma lista de uuid separada por vírgula.',
  });

function agrupar(permitidos: readonly string[]) {
  const mensagem = `agrupar aceita: ${permitidos.join(', ')}`;
  return z.string({ error: mensagem }).refine(
    (v) => {
      const itens = lista(v);
      return (
        itens.length > 0 &&
        itens.every((i) => permitidos.includes(i)) &&
        new Set(itens).size === itens.length
      );
    },
    { message: mensagem },
  );
}

/** Quantos meses há de `de` até `ate` (inclusive). */
export function mesesEntre(de: string, ate: string): number {
  const [a1, m1] = de.split('-').map(Number) as [number, number];
  const [a2, m2] = ate.split('-').map(Number) as [number, number];
  return (a2 - a1) * 12 + (m2 - m1) + 1;
}

function filtros(permitidos: readonly string[]) {
  return z
    .object({
      de: mes,
      ate: mes,
      /** Lista de uuid de empresas separada por vírgula. */
      empresa: listaUuid.optional(),
      cidade: z.string().trim().min(1).max(80).optional(),
      filialId: z.uuid().optional(),
      departamento: z.uuid().optional(),
      agrupar: agrupar(permitidos),
    })
    .refine((f) => f.de <= f.ate, { message: 'de precisa ser menor ou igual a ate.', path: ['de'] })
    .refine((f) => mesesEntre(f.de, f.ate) <= MAX_MESES, {
      message: `O período vai até ${MAX_MESES} meses.`,
      path: ['ate'],
    });
}

export const filtrosGastosSchema = filtros(DIMENSOES_GASTOS);
export const filtrosBloqueiosSchema = filtros(DIMENSOES_BLOQUEIOS);
export const filtrosPeriodoSchema = z
  .object({ de: mes, ate: mes })
  .refine((f) => f.de <= f.ate, { message: 'de precisa ser menor ou igual a ate.', path: ['de'] })
  .refine((f) => mesesEntre(f.de, f.ate) <= MAX_MESES, {
    message: `O período vai até ${MAX_MESES} meses.`,
    path: ['ate'],
  });

export type FiltrosGastos = z.output<typeof filtrosGastosSchema>;
export type FiltrosBloqueios = z.output<typeof filtrosBloqueiosSchema>;
export type FiltrosPeriodo = z.output<typeof filtrosPeriodoSchema>;

/** Lista da query (`agrupar`, `empresa`) já validada. */
export function itensDaLista<T extends string>(valor: string | undefined): T[] {
  return valor ? (lista(valor) as T[]) : [];
}

/** Filtros resolvidos (query ∩ escopo), prontos para o SQL. */
export interface FiltrosSql {
  /** Início do mês `de` em Cuiabá (instante UTC). */
  inicio: Date;
  /** Início do mês seguinte a `ate` em Cuiabá (exclusivo). */
  fim: Date;
  /** Competência (coluna `date`, 00:00 UTC) do mês `de`. */
  competenciaDe: Date;
  /** Competência do mês seguinte a `ate` (exclusiva). */
  competenciaFim: Date;
  empresaIds?: string[];
  cidade?: string;
  filialIds?: string[];
  departamentoIds?: string[];
}

/** Linha agregada antes do arredondamento (dimensões pedidas + medidas). */
export type LinhaBruta = Record<string, string | number | null>;
