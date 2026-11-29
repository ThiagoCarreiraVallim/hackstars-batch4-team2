// GET /diretoria/resumo e /diretoria/ranking (F13): só diretoria e gestão de frota.
import { z } from 'zod';
import {
  filtrosRecorte,
  msgPeriodo,
  msgTamanho,
  refinarPeriodo,
  refinarTamanho,
} from '../metas/recorte';

const { departamento: _departamento, ...semDepartamento } = filtrosRecorte;

export const filtrosDiretoriaSchema = z
  .object(semDepartamento)
  .refine(refinarPeriodo, msgPeriodo)
  .refine(refinarTamanho, msgTamanho);
export type FiltrosDiretoria = z.output<typeof filtrosDiretoriaSchema>;

export interface FilialRanking {
  posicao: number;
  filialId: string;
  filial: string;
  cidade: string;
  empresaId: string | null;
  empresa: string | null;
  nota: number;
  faixa: string;
  gasto: number;
  excessoMetaReais: number;
}
