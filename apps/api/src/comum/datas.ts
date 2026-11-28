// Datas na borda da API. Coluna `date` do Postgres sai como 'AAAA-MM-DD' (o agente valida
// com pydantic `date`); filtros por dia usam o fuso de Cuiabá (UTC-4, sem horário de verão).

export const FUSO_CUIABA = '-04:00';

/** Date (meia-noite UTC, como o Drizzle lê `date`) → 'AAAA-MM-DD'. */
export function diaIso(valor: Date | null | undefined): string | null {
  return valor ? valor.toISOString().slice(0, 10) : null;
}

/** 'AAAA-MM-DD' → início do dia em Cuiabá. */
export function inicioDoDia(dia: string): Date {
  return new Date(`${dia}T00:00:00${FUSO_CUIABA}`);
}

/** 'AAAA-MM-DD' → início do dia seguinte em Cuiabá (limite exclusivo). */
export function fimDoDia(dia: string): Date {
  return new Date(inicioDoDia(dia).getTime() + 24 * 60 * 60 * 1000);
}
