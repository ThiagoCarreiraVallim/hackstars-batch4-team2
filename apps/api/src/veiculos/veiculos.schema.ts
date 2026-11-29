// DTOs do módulo veiculos (zod, R7). Partem do veiculoSchema de @frota/domain.
// No JSON os campos chegam e saem em snake_case (ZodPipe / SnakeCaseInterceptor).
import {
  CARTAO_STATUS,
  COMBUSTIVEIS,
  CONTRATO_TIPOS,
  ORIGENS_DADO,
  VEICULO_SITUACOES,
  VEICULO_TIPOS,
  VEICULO_USOS,
  VINCULOS_PRIME,
  cartaoPrimeSchema,
  veiculoSchema,
} from '@frota/domain';
import { z } from 'zod';

export const filtrosVeiculosSchema = z.object({
  empresaId: z.uuid().optional(),
  filialId: z.uuid().optional(),
  centroCustoId: z.uuid().optional(),
  uso: z.enum(VEICULO_USOS).optional(),
  departamentoId: z.uuid().optional(),
  condutorId: z.uuid().optional(),
  situacao: z.enum(VEICULO_SITUACOES).optional(),
  contrato: z.enum(CONTRATO_TIPOS).optional(),
  /** Trecho da placa, marca ou modelo. */
  busca: z.string().trim().min(1).max(50).optional(),
  limite: z.coerce.number().int().min(1).max(1000).default(500),
  offset: z.coerce.number().int().min(0).default(0),
});
export type FiltrosVeiculos = z.output<typeof filtrosVeiculosSchema>;

const d = veiculoSchema.shape;

/** Campos editáveis, sem padrão (o PATCH não pode resetar nada). */
const camposVeiculo = z.object({
  placa: d.placa,
  marca: d.marca,
  modelo: d.modelo,
  ano: d.ano,
  empresaId: z.uuid().nullable(),
  filialId: d.filialId,
  /** null = sem departamento fixo. */
  departamentoId: z.uuid().nullable(),
  centroCustoId: z.uuid().nullable(),
  /** null = sem condutor fixo. */
  condutorId: d.condutorId,
  uso: z.enum(VEICULO_USOS),
  tipo: z.enum(VEICULO_TIPOS).nullable(),
  situacao: d.situacao,
  kmAtual: d.kmAtual,
  combustivel: z.enum(COMBUSTIVEIS).nullable(),
  capacidadeTanqueL: z.number().positive().max(500).nullable(),
  renavam: z
    .string()
    .regex(/^\d{9,11}$/, 'RENAVAM tem 9 a 11 dígitos')
    .nullable(),
  chassi: z.string().trim().length(17, 'Chassi tem 17 caracteres').nullable(),
  cartaoFinal: cartaoPrimeSchema.shape.final.nullable(),
  exigirDocumentacao: z.boolean(),
});

export const criarVeiculoSchema = camposVeiculo
  .partial({
    empresaId: true,
    departamentoId: true,
    tipo: true,
    centroCustoId: true,
    condutorId: true,
    combustivel: true,
    capacidadeTanqueL: true,
    renavam: true,
    chassi: true,
    cartaoFinal: true,
  })
  .extend({
    situacao: d.situacao.default('ativo'),
    kmAtual: d.kmAtual.default(0),
    uso: z.enum(VEICULO_USOS).default('individual'),
    exigirDocumentacao: z.boolean().default(false),
    /** Cria o contrato inicial; padrão: próprio, a partir de hoje. */
    contrato: z.enum(CONTRATO_TIPOS).default('proprio'),
  });
export type CriarVeiculo = z.output<typeof criarVeiculoSchema>;

export const atualizarVeiculoSchema = camposVeiculo
  .extend({
    cartaoStatus: z.enum(CARTAO_STATUS),
    cartaoMotivo: z.string().trim().min(1).max(200).nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo.');
export type AtualizarVeiculo = z.output<typeof atualizarVeiculoSchema>;

/** Resposta (contrato do agente: backend/modelos.py › Veiculo). */
/** O que o export do Prime traz sobre o veículo (unidade, subunidade, vínculo, saldo). */
export const primeVeiculoSchema = z.object({
  /** cod_veiculo do Prime; null sem o escopo dados_pessoais:ler (liga ao cadastro real). */
  codigo: z.number().int().nullable(),
  /** Unidade do Prime (= filial), como o Prime escreve. */
  unidade: z.string().nullable(),
  /** Subunidade do Prime (= centro de custo). */
  subunidade: z.string().nullable(),
  vinculo: z.enum(VINCULOS_PRIME).nullable(),
  /** tipo_veiculo do Prime (LEVE, PASSEIO, UTILITARIO, PESADO, MOTO). */
  tipo: z.string().nullable(),
  prefixo: z.string().nullable(),
  saldoContratado: z.number().nullable(),
  saldoRestante: z.number().nullable(),
  atualizadoEm: z.date().nullable(),
});

export const veiculoRespostaSchema = z.object({
  id: z.uuid(),
  placa: z.string(),
  marca: z.string(),
  modelo: z.string(),
  /** null = o Prime não informa o ano. */
  ano: z.number().int().nullable(),
  empresaId: z.uuid().nullable(),
  filialId: z.uuid(),
  departamentoId: z.uuid().nullable(),
  centroCustoId: z.uuid().nullable(),
  condutorId: z.uuid().nullable(),
  uso: z.enum(VEICULO_USOS),
  tipo: z.enum(VEICULO_TIPOS).nullable(),
  situacao: z.enum(VEICULO_SITUACOES),
  kmAtual: z.number().int(),
  combustivel: z.enum(COMBUSTIVEIS).nullable(),
  /** Do veículo ou, se vazio, do modelo (tanques_modelo). */
  capacidadeTanqueL: z.number().nullable(),
  renavam: z.string().nullable(),
  chassi: z.string().nullable(),
  /** Tipo do contrato vigente (o mais recente). */
  contrato: z.enum(CONTRATO_TIPOS).nullable(),
  cartao: cartaoPrimeSchema.nullable(),
  /** Cadastro do veículo no Prime; null = veículo sem código do Prime. */
  prime: primeVeiculoSchema.nullable(),
  exigirDocumentacao: z.boolean(),
  /**
   * sistema, simulado ou prime_anonimizado. `prime_anonimizado` = carga do Prime
   * PSEUDONIMIZADA (o nome do valor ficou da 1ª versão; continua sendo dado pessoal, LGPD
   * art. 13 §4; docs/DADOS-REAIS.md).
   */
  origemDado: z.enum(ORIGENS_DADO),
  simulado: z.boolean(),
  criadoEm: z.date(),
  atualizadoEm: z.date(),
});
export type VeiculoResposta = z.output<typeof veiculoRespostaSchema>;
