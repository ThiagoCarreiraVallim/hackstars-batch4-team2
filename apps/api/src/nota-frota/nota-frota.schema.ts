// GET /painel/nota-frota (F13): Nota da Frota 0 a 100, pesos 30/30/20/20, por filial, empresa
// ou mês. Saiu do módulo do painel para não conflitar com a issue do painel.
import { z } from 'zod';
import {
  filtrosRecorte,
  msgPeriodo,
  msgTamanho,
  refinarPeriodo,
  refinarTamanho,
} from '../metas/recorte';

export const AGRUPAMENTOS_NOTA = ['filial', 'empresa', 'mes'] as const;
export type AgrupamentoNota = (typeof AGRUPAMENTOS_NOTA)[number];

export const filtrosNotaSchema = z
  .object({ ...filtrosRecorte, agrupar: z.enum(AGRUPAMENTOS_NOTA).default('filial') })
  .refine(refinarPeriodo, msgPeriodo)
  .refine(refinarTamanho, msgTamanho);
export type FiltrosNota = z.output<typeof filtrosNotaSchema>;

export interface ChamadoNota {
  id: string;
  filialId: string;
  status: string;
  /** Prazo da categoria em horas (TODO(C5): categorias_chamado quando estiver no main). */
  slaHoras: number;
  responsavel: string | null;
  abertoEm: Date;
  resolvidoEm: Date | null;
}

export interface PessoaNota {
  id: string;
  filialId: string;
  papel: string;
  cnhValidade: Date | null;
  telefones: number;
}
