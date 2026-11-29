// Resposta SINTÉTICA de GET /antes-depois/indicadores (snake_case). Sem dado real.
import { indicadoresSchema } from '../api';

export const INDICADORES_API = {
  checklists_em_dia: { em_dia: 112, total: 137, pct: 82 },
  chamados_com_responsavel: { com_responsavel: 9, total: 12, pct: 75 },
  chamados_no_prazo: { no_prazo: 10, total: 12, pct: 83 },
  periodo_chamados: { de: '2026-10-29T16:00:00.000Z', ate: '2026-11-28T16:00:00.000Z' },
  atualizado_em: '2026-11-28T16:00:00.000Z',
  simulado: true,
};

export const indicadores = (mudanca: Partial<typeof INDICADORES_API> = {}) =>
  indicadoresSchema.parse({ ...INDICADORES_API, ...mudanca });
