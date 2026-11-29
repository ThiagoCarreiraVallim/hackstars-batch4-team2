// F05: fechamento mensal por filial (`fechamentos_mensais`). A apuração (combustível do Prime,
// faturas das locadoras e notas do financeiro local no orçamento) é feita na leitura; fechar
// congela os totais, as pendências e o SHA-256 do pacote. Reabrir volta para revisão.
import type { FECHAMENTO_SITUACOES, OrcamentoCategoria } from '@frota/domain';
import { z } from 'zod';

const mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use o formato AAAA-MM.');
const texto = (min: number, mensagem: string) => z.string().trim().min(min, mensagem).max(500);

export const filtrosFechamentoSchema = z.object({
  /** Mês (AAAA-MM). Padrão: o mês anterior ao corrente em Cuiabá. */
  mes: mes.optional(),
});
export type FiltrosFechamento = z.output<typeof filtrosFechamentoSchema>;

export const fecharSchema = z.object({
  mes,
  filialId: z.uuid(),
  /** Obrigatória quando há pendências: por que fechar assim mesmo. */
  justificativa: texto(5, 'Explique por que fechar com pendências.').optional(),
});
export type Fechar = z.output<typeof fecharSchema>;

export const reabrirSchema = z.object({
  mes,
  filialId: z.uuid(),
  motivo: texto(5, 'Explique por que reabrir o mês.'),
});
export type Reabrir = z.output<typeof reabrirSchema>;

export type SituacaoFechamento = (typeof FECHAMENTO_SITUACOES)[number];

export interface FilialFechamento {
  id: string;
  nome: string;
  cidade: string;
  empresaId: string | null;
  empresa: string | null;
}

export interface PrimeFilial {
  filialId: string;
  valor: number;
  abastecimentos: number;
}

export interface OrcamentoFilial {
  filialId: string;
  area: string;
  categoria: OrcamentoCategoria;
  origem: 'cartao_prime' | 'financeiro_local' | 'locadora';
  previsto: number;
  realizado: number | null;
}

export interface Pendencia {
  tipo: 'falta_fatura' | 'falta_nota' | 'prime_divergente';
  descricao: string;
  valor?: number;
}

export interface RegistroFechamento {
  id: string;
  filialId: string;
  /** AAAA-MM */
  mes: string;
  situacao: SituacaoFechamento;
  totalPrime: number | null;
  totalFaturas: number | null;
  totalNotas: number | null;
  divergencias: Pendencia[];
  sha256: string | null;
  assinadoPor: string | null;
  assinadoEm: Date | null;
  enviadoEm: Date | null;
}

export type NovoRegistroFechamento = Omit<RegistroFechamento, 'id' | 'enviadoEm'>;
