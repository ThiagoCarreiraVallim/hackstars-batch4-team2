// GET /relatorios/{gastos,filiais,metas,bloqueios}: dados FICTÍCIOS (sem banco) no mesmo
// formato da tela /relatorios do web. Entrada e saída em snake_case via ZodPipe e interceptor.
import { z } from 'zod';

export const PERIODOS = [
  { id: 'semana', dias: 7, descricao: 'últimos 7 dias' },
  { id: 'quinzena', dias: 15, descricao: 'últimos 15 dias' },
  { id: 'mes', dias: 30, descricao: 'novembro/2026' },
  { id: 'trimestre', dias: 90, descricao: 'set a nov/2026' },
  { id: 'semestre', dias: 180, descricao: 'jun a nov/2026' },
  { id: 'ano', dias: 365, descricao: 'jan a nov/2026' },
] as const;
export type Periodo = (typeof PERIODOS)[number]['id'];

export const filtrosRelatorioSchema = z.object({
  periodo: z.enum(PERIODOS.map((p) => p.id) as [Periodo, ...Periodo[]]).default('mes'),
  /** Cidade da filial (ex.: Sinop). Sem valor: todas as filiais. */
  filial: z.string().trim().min(1).max(80).optional(),
});
export type FiltrosRelatorio = z.output<typeof filtrosRelatorioSchema>;

export type Tom = 'sucesso' | 'atencao' | 'critico';

export interface LinhaFilial {
  filial: string;
  veiculos: number;
  combustivel: number;
  manutencao: number;
  locacao: number;
  gasto: number;
  meta: number;
  /** gasto ÷ meta (1 = na meta). */
  pctMeta: number;
  km: number;
  custoKm: number;
  metaCustoKm: number;
  /** Fração 0..1 de veículos com checklist em dia. */
  checklistEmDia: number;
  bloqueios: number;
  tom: Tom;
}

export interface Totais {
  combustivel: number;
  manutencao: number;
  locacao: number;
  gasto: number;
  meta: number;
  pctMeta: number;
  km: number;
  custoKm: number;
  metaCustoKm: number;
  checklistEmDia: number;
  veiculos: number;
}

export interface Bloqueio {
  id: string;
  placa: string;
  filial: string;
  motivo: string;
  bloqueadoEm: string;
  /** Null enquanto o veículo segue bloqueado no Prime. */
  liberadoEm: string | null;
  horas: number;
}

export interface Cabecalho {
  periodo: Periodo;
  rotuloPeriodo: string;
  filial: string | null;
  geradoEm: string;
  simulado: true;
}
