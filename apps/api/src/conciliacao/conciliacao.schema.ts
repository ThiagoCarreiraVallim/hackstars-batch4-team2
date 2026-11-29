// F06: conciliação de km por veículo e mês: abastecido (hodômetro nos abastecimentos do Prime)
// × rastreado (Mobi7/SigaSul, `rastreamentos_km`) × faturado (OS de serviço ao cliente). O
// hodômetro informado pelo condutor (`registros_km`) aparece ao lado, fora da regra.
import { TOLERANCIA_PADRAO_PCT, type ResultadoConciliacao } from '@frota/domain';
import { z } from 'zod';

const mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use o formato AAAA-MM.');

export const filtrosConciliacaoSchema = z.object({
  /** Mês (AAAA-MM). Padrão: o mês corrente em Cuiabá. */
  mes: mes.optional(),
  filialId: z.uuid().optional(),
  departamentoId: z.uuid().optional(),
  /** Desvio aceito entre as fontes, em %. */
  toleranciaPct: z.coerce.number().min(1).max(100).default(TOLERANCIA_PADRAO_PCT),
});
export type FiltrosConciliacao = z.output<typeof filtrosConciliacaoSchema>;

export const aprovarConciliacaoSchema = z.object({
  veiculoId: z.uuid(),
  mes,
  justificativa: z
    .string()
    .trim()
    .min(5, 'Explique em poucas palavras por que o desvio está certo.')
    .max(500),
  /** Mesma tolerância da tela, para gravar o desvio do jeito que a pessoa viu. */
  toleranciaPct: z.number().min(1).max(100).default(TOLERANCIA_PADRAO_PCT),
});
export type AprovarConciliacao = z.output<typeof aprovarConciliacaoSchema>;

export interface VeiculoConciliacao {
  id: string;
  placa: string;
  empresaId: string | null;
  filialId: string | null;
  filial: string | null;
  departamentoId: string | null;
  departamento: string | null;
}

/** Menor e maior leitura de hodômetro no mês. */
export interface Hodometro {
  veiculoId: string;
  minimo: number;
  maximo: number;
  leituras: number;
}

export interface KmRastreado {
  veiculoId: string;
  km: number;
  fontes: string[];
  importadoEm: Date | null;
}

export interface KmFaturado {
  veiculoId: string;
  km: number;
  ordens: number;
}

export interface AprovacaoConciliacao {
  veiculoId: string;
  /** AAAA-MM */
  mes: string;
  kmAbastecido: number | null;
  kmRastreado: number | null;
  kmFaturado: number | null;
  maiorDesvioPct: number | null;
  justificativa: string;
  aprovadoPor: string;
  aprovadoEm: Date;
}

export interface DadosConciliacao {
  abastecido: Hodometro[];
  informado: Hodometro[];
  rastreado: KmRastreado[];
  faturado: KmFaturado[];
  aprovacoes: AprovacaoConciliacao[];
}

export interface LinhaConciliacao {
  veiculoId: string;
  placa: string;
  filialId: string | null;
  filial: string | null;
  departamentoId: string | null;
  departamento: string | null;
  kmAbastecido: number | null;
  kmRastreado: number | null;
  kmFaturado: number | null;
  /** Hodômetro informado pelo condutor (texto, foto, checklist), fora da regra. */
  kmInformado: number | null;
  ordensServico: number;
  fontesRastreador: string[];
  status: ResultadoConciliacao['status'];
  desvios: ResultadoConciliacao['desvios'];
  maiorDesvioPct: number | null;
  aprovacao: Omit<AprovacaoConciliacao, 'veiculoId' | 'mes'> | null;
}
