// F14: indicadores do "Antes x depois" medidos ao vivo (checklists em dia, chamados com
// responsável e no prazo). As linhas "Meta" da tela são fixas e não passam por aqui.
import { z } from 'zod';

export const filtrosAntesDepoisSchema = z.object({
  filialId: z.uuid().optional(),
  /** Id do departamento (mesmo nome de GET /checklists/semana). */
  departamento: z.uuid().optional(),
});
export type FiltrosAntesDepois = z.output<typeof filtrosAntesDepoisSchema>;

/** Janela dos chamados contados. */
export const DIAS_CHAMADOS = 30;

/** `pct`: inteiro de 0 a 100; null quando `total = 0`. */
const total = { total: z.number().int(), pct: z.number().int().nullable() };

export const indicadoresAntesDepoisSchema = z.object({
  checklistsEmDia: z.object({ emDia: z.number().int(), ...total }),
  chamadosComResponsavel: z.object({ comResponsavel: z.number().int(), ...total }),
  chamadosNoPrazo: z.object({ noPrazo: z.number().int(), ...total }),
  periodoChamados: z.object({ de: z.date(), ate: z.date() }),
  atualizadoEm: z.date(),
  /** true quando todas as linhas usadas vêm do seed simulado. */
  simulado: z.boolean(),
});

export interface Fracao {
  total: number;
  pct: number | null;
}

export interface IndicadoresAntesDepois {
  checklistsEmDia: Fracao & { emDia: number };
  chamadosComResponsavel: Fracao & { comResponsavel: number };
  chamadosNoPrazo: Fracao & { noPrazo: number };
  periodoChamados: { de: Date; ate: Date };
  atualizadoEm: Date;
  simulado: boolean;
}
