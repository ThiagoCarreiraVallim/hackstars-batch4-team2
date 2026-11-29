// F13: metas por filial × departamento (GET/PUT /metas) e o resultado mês a mês
// (GET /metas/resultado). JSON em snake_case na borda (ZodPipe e SnakeCaseInterceptor).
import { z } from 'zod';
import { mesSchema } from '../comum/consulta';
import type { RespostaC3 } from './gastos.port';
import { filtrosRecorte, msgPeriodo, msgTamanho, refinarPeriodo, refinarTamanho } from './recorte';

export const filtrosMetasSchema = z.object({
  filialId: z.uuid().optional(),
  departamentoId: z.uuid().optional(),
});
export type FiltrosMetas = z.output<typeof filtrosMetasSchema>;

const numeroPositivo = (max: number) =>
  z.coerce
    .number({ message: 'Informe um número.' })
    .gt(0, 'Informe um número maior que zero.')
    .max(max, `Informe no máximo ${max}.`);

export const definirMetaSchema = z.object({
  filialId: z.uuid().nullable(),
  departamentoId: z.uuid().nullable(),
  /** AAAA-MM: mês a partir do qual vale. */
  competenciaInicio: mesSchema,
  combustivelLitrosMes: numeroPositivo(100_000),
  manutencaoReaisMes: z.coerce
    .number({ message: 'Informe um número.' })
    .min(0, 'Informe um número maior ou igual a zero.')
    .max(10_000_000, 'Informe no máximo 10000000.'),
  custoKmReais: numeroPositivo(100),
  checklistEmDiaPct: z.coerce
    .number({ message: 'Informe um número.' })
    .int('Informe um número inteiro.')
    .min(0, 'Informe de 0 a 100.')
    .max(100, 'Informe de 0 a 100.'),
});
export type DefinirMeta = z.output<typeof definirMetaSchema>;

export interface MetaResposta {
  id: string;
  filialId: string | null;
  filial: string | null;
  departamentoId: string | null;
  departamento: string | null;
  /** AAAA-MM-DD (1º dia do mês). */
  competenciaInicio: string;
  combustivelLitrosMes: number;
  manutencaoReaisMes: number;
  custoKmReais: number;
  checklistEmDiaPct: number;
  /** true = padrão do grupo (todas as filiais, qualquer departamento). */
  padrao: boolean;
  atualizadoPor: string | null;
  atualizadoEm: Date;
  simulado: boolean;
}

export const filtrosResultadoSchema = z
  .object(filtrosRecorte)
  .refine(refinarPeriodo, msgPeriodo)
  .refine(refinarTamanho, msgTamanho);
export type FiltrosResultado = z.output<typeof filtrosResultadoSchema>;

export interface LinhaResultado {
  filialId: string;
  filial: string;
  empresa: string | null;
  cidade: string;
  departamentoId: string | null;
  departamento: string | null;
  /** AAAA-MM. */
  mes: string;
  combustivel: {
    metaL: number | null;
    realizadoL: number;
    gasto: number;
    pct: number | null;
    /** Litros por tipo de combustível (etanol, gasolina, diesel, gnv...). */
    porTipo: Record<string, number>;
  };
  manutencao: { meta: number | null; realizado: number; pct: number | null };
  custoKm: {
    meta: number | null;
    realizado: number | null;
    pct: number | null;
    /** Km rodados e gasto (combustível + manutenção) usados na conta. */
    km: number;
    gasto: number;
  };
  checklists: {
    metaPct: number;
    emDiaPct: number | null;
    /** Veículo-semanas em dia e total. */
    emDia: number;
    total: number;
  };
}

export interface RespostaResultado {
  linhas: LinhaResultado[];
  origem: RespostaC3['origem'];
  simulado: boolean;
}
