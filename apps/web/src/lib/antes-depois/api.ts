// GET /antes-depois/indicadores (F14): o que já é medido pelo uso do sistema. Resposta da API
// em snake_case validada com zod (R7) e convertida para camelCase.
import { z } from 'zod';
import type { IndicadoresApi } from '../metas/api';

const total = { total: z.number().int(), pct: z.number().nullable() };
const data = z.string().transform((v) => new Date(v));

export const indicadoresSchema = z
  .object({
    checklists_em_dia: z.object({ em_dia: z.number().int(), ...total }),
    chamados_com_responsavel: z.object({ com_responsavel: z.number().int(), ...total }),
    chamados_no_prazo: z.object({ no_prazo: z.number().int(), ...total }),
    periodo_chamados: z.object({ de: data, ate: data }),
    atualizado_em: data,
    simulado: z.boolean(),
  })
  .transform((r) => ({
    checklistsEmDia: {
      parte: r.checklists_em_dia.em_dia,
      total: r.checklists_em_dia.total,
      pct: r.checklists_em_dia.pct,
    },
    chamadosComResponsavel: {
      parte: r.chamados_com_responsavel.com_responsavel,
      total: r.chamados_com_responsavel.total,
      pct: r.chamados_com_responsavel.pct,
    },
    chamadosNoPrazo: {
      parte: r.chamados_no_prazo.no_prazo,
      total: r.chamados_no_prazo.total,
      pct: r.chamados_no_prazo.pct,
    },
    periodoChamados: r.periodo_chamados,
    atualizadoEm: r.atualizado_em,
    simulado: r.simulado,
  }));
export type IndicadoresAntesDepois = z.output<typeof indicadoresSchema>;

export interface FiltrosAntesDepois {
  filialId?: string;
  departamento?: string;
}

export function buscarIndicadores(
  api: Pick<IndicadoresApi, 'get'>,
  f: FiltrosAntesDepois = {},
): Promise<IndicadoresAntesDepois> {
  return api.get('/antes-depois/indicadores', indicadoresSchema, {
    filial_id: f.filialId,
    departamento: f.departamento,
  });
}
