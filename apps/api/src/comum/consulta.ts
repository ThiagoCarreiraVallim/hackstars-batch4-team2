// Peças de zod reaproveitadas nos filtros (query string) e nas respostas dos módulos.
import { z } from 'zod';

/** "true" / "false" da query string (z.coerce.boolean trataria "false" como true). */
export const booleanoConsulta = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

/** Dia AAAA-MM-DD → Date 00:00 UTC (como o Postgres devolve colunas `date`). */
export const diaSchema = z.iso
  .date('Use o formato AAAA-MM-DD.')
  .transform((v) => new Date(`${v}T00:00:00Z`));

/** Mês AAAA-MM → primeiro dia do mês (00:00 UTC). */
export const mesSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use o formato AAAA-MM.')
  .transform((v) => new Date(`${v}-01T00:00:00Z`));

export const paginacao = {
  limite: z.coerce.number().int().min(1).max(1000).default(500),
  offset: z.coerce.number().int().min(0).default(0),
};

/** Coluna `date` na resposta: "AAAA-MM-DD" (o agente lê como `date`, sem hora). */
export function dataIso(data: Date | null | undefined): string | null {
  return data ? data.toISOString().slice(0, 10) : null;
}

/** Primeiro dia do mês seguinte (fim exclusivo de um período mensal). */
export function mesSeguinte(inicio: Date): Date {
  return new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + 1, 1));
}

/** Mês corrente em Mato Grosso (UTC-4), como primeiro dia 00:00 UTC. */
export function mesAtual(agora: Date): Date {
  const local = new Date(agora.getTime() - 4 * 60 * 60 * 1000);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1));
}

/** Campo de texto opcional que aceita null para limpar. */
export const textoOpcional = (max = 500) => z.string().trim().min(1).max(max).nullable();

const FUSO_MT_MS = 4 * 60 * 60 * 1000;

/** 00:00 em MT do dia (Date 00:00 UTC vindo de `diaSchema`) como instante UTC. */
export function inicioDiaMt(dia: Date): Date {
  return new Date(dia.getTime() + FUSO_MT_MS);
}

/** Fim exclusivo do dia em MT: 00:00 do dia seguinte. */
export function fimDiaMt(dia: Date): Date {
  return new Date(dia.getTime() + 86_400_000 + FUSO_MT_MS);
}
