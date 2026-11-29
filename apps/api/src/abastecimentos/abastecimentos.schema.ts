// DTOs da leitura de abastecimentos (transações do Prime) e do consumo km/l por veículo.
// Gravação de comprovante e a sub-rota do agente (/veiculos/:id/abastecimentos) ficam em
// outro módulo.
import { ABASTECIMENTO_STATUS, COMBUSTIVEIS, ORIGENS, ORIGENS_DADO } from '@frota/domain';
import { z } from 'zod';
import { diaSchema, paginacao } from '../comum/consulta';

const periodo = {
  /** Dia inicial (AAAA-MM-DD, inclusive, horário de MT). */
  desde: diaSchema.optional(),
  /** Dia final (AAAA-MM-DD, inclusive, horário de MT). */
  ate: diaSchema.optional(),
};

const refinarPeriodo = (v: { desde?: Date; ate?: Date }) => !v.desde || !v.ate || v.desde <= v.ate;
const msgPeriodo = { message: 'desde deve ser anterior ou igual a ate.', path: ['ate'] };

export const filtrosAbastecimentosSchema = z
  .object({
    veiculoId: z.uuid().optional(),
    condutorId: z.uuid().optional(),
    filialId: z.uuid().optional(),
    empresaId: z.uuid().optional(),
    status: z.enum(ABASTECIMENTO_STATUS).optional(),
    /** Código da regra que bloqueou (ex.: capacidade_tanque, media_km; BLOQUEIOS_PRIME). */
    codigoBloqueio: z.string().trim().min(1).max(50).optional(),
    postoId: z.uuid().optional(),
    combustivel: z.enum(COMBUSTIVEIS).optional(),
    origem: z.enum(ORIGENS).optional(),
    ...periodo,
    ...paginacao,
  })
  .refine(refinarPeriodo, msgPeriodo);
export type FiltrosAbastecimentos = z.output<typeof filtrosAbastecimentosSchema>;

export const filtrosConsumoSchema = z
  .object({
    veiculoId: z.uuid().optional(),
    filialId: z.uuid().optional(),
    empresaId: z.uuid().optional(),
    ...periodo,
  })
  .refine(refinarPeriodo, msgPeriodo);
export type FiltrosConsumo = z.output<typeof filtrosConsumoSchema>;

export const abastecimentoRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid(),
  placa: z.string(),
  filialId: z.uuid(),
  condutorId: z.uuid().nullable(),
  condutor: z.string().nullable(),
  ocorridoEm: z.date(),
  posto: z.string(),
  /** Cadastro do posto (postos); null = posto sem CNPJ no Prime. */
  postoId: z.uuid().nullable(),
  postoCnpj: z.string().nullable(),
  cidade: z.string().nullable(),
  litros: z.number(),
  valor: z.number(),
  precoLitro: z.number().nullable(),
  km: z.number().int().nullable(),
  /** Km da transação anterior segundo o Prime. */
  kmAnterior: z.number().int().nullable(),
  combustivel: z.enum(COMBUSTIVEIS),
  /** Produto exato do Prime (DIESEL S10, GASOLINA ADITIVADA...). */
  produtoPrime: z.string().nullable(),
  status: z.enum(ABASTECIMENTO_STATUS),
  /** Motivo legível (rótulo do bloqueio). */
  motivoRecusa: z.string().nullable(),
  codigoBloqueio: z.string().nullable(),
  /** Texto exato do Prime (ParametroBloqueio, cortado em ~25 caracteres). */
  mensagemPrime: z.string().nullable(),
  tipoVendaPrime: z.string().nullable(),
  kmPorLitroPrime: z.number().nullable(),
  emissaoCo2Kg: z.number().nullable(),
  cartaoFinal: z.string().nullable(),
  origem: z.enum(ORIGENS),
  origemDado: z.enum(ORIGENS_DADO),
  simulado: z.boolean(),
});
export type AbastecimentoResposta = z.output<typeof abastecimentoRespostaSchema>;

const faixaSchema = z.object({ min: z.number(), max: z.number() });

export const consumoRespostaSchema = z.object({
  veiculoId: z.uuid(),
  placa: z.string(),
  filialId: z.uuid(),
  combustivel: z.enum(COMBUSTIVEIS).nullable(),
  /** Faixa de km/l da regra de abastecimento que vale para o veículo (F14). */
  faixa: faixaSchema.nullable(),
  abastecimentos: z.number().int(),
  recusados: z.number().int(),
  litros: z.number(),
  valor: z.number(),
  kmRodado: z.number().nullable(),
  kmPorLitro: z.number().nullable(),
  custoPorKm: z.number().nullable(),
  foraDaFaixa: z.boolean().nullable(),
  anomalias: z.array(
    z.object({
      tipo: z.enum(['hodometro_volta', 'sem_km']),
      ocorridoEm: z.date(),
      km: z.number().optional(),
      kmAnterior: z.number().optional(),
      motivo: z.string(),
    }),
  ),
  motivo: z.string(),
});
export type ConsumoResposta = z.output<typeof consumoRespostaSchema>;
