// DTOs da lista de gestão, da ficha do veículo, dos condutores vinculados, da linha do tempo,
// do CRLV e do intervalo de revisão (F01, #49). JSON em snake_case na borda.
import { CARTAO_STATUS, COMBUSTIVEIS, VEICULO_SITUACOES, VINCULOS_PRIME } from '@frota/domain';
import { z } from 'zod';
import { sha256Schema } from '../armazenamento/evidencias.schema';
import { diaSchema } from '../comum/consulta';

export const FROTAS = ['propria', 'locada'] as const;
export type Frota = (typeof FROTAS)[number];
/** Lista: liberado ao condutor, com arquivo não liberado, ou sem arquivo. */
export const SITUACOES_CRLV = ['liberado', 'nao_liberado', 'sem_documento'] as const;
export type SituacaoCrlvLiberacao = (typeof SITUACOES_CRLV)[number];
export const SITUACOES_VENCIMENTO_CRLV = [
  'em_dia',
  'vence_em_breve',
  'vencido',
  'sem_documento',
] as const;
export const CNH_SITUACOES = ['valida', 'vence_30d', 'vencida', 'sem_dado'] as const;
export type CnhSituacao = (typeof CNH_SITUACOES)[number];
export const TIPOS_EVENTO = ['checklist', 'abastecimento', 'chamado', 'auditoria'] as const;
/** Arquivos aceitos no CRLV. */
export const MIMETYPES_CRLV = ['application/pdf', 'image/jpeg', 'image/png'] as const;

export const filtrosGestaoSchema = z.object({
  empresaId: z.uuid().optional(),
  filialId: z.uuid().optional(),
  departamentoId: z.uuid().optional(),
  situacao: z.enum(VEICULO_SITUACOES).optional(),
  /** Trecho da placa, marca ou modelo. */
  busca: z.string().trim().min(1).max(50).optional(),
});
export type FiltrosGestao = z.output<typeof filtrosGestaoSchema>;

const refSchema = z.object({ id: z.uuid(), nome: z.string() });

export const revisaoRespostaSchema = z.object({
  kmAlvo: z.number().int(),
  faltaKm: z.number().int(),
  /** null = sem km/dia confiável nos últimos 90 dias. */
  dias: z.number().int().nullable(),
  /** AAAA-MM-DD. */
  dataEstimada: z.string().nullable(),
  base: z.enum(['programada', 'intervalo']),
  intervaloKm: z.number().int(),
  kmPorDia: z.number().nullable(),
  estimado: z.literal(true),
});
export type RevisaoResposta = z.output<typeof revisaoRespostaSchema>;

export const crlvResumoSchema = z.object({
  situacao: z.enum(SITUACOES_CRLV),
  /** AAAA-MM-DD; null = sem validade cadastrada. */
  vencimento: z.string().nullable(),
  situacaoVencimento: z.enum(SITUACOES_VENCIMENTO_CRLV),
});

export const condutorVinculadoSchema = z.object({
  pessoaId: z.uuid(),
  nome: z.string(),
  principal: z.boolean(),
});

export const veiculoGestaoSchema = z.object({
  id: z.uuid(),
  placa: z.string(),
  marca: z.string(),
  modelo: z.string(),
  ano: z.number().int().nullable(),
  situacao: z.enum(VEICULO_SITUACOES),
  frota: z.enum(FROTAS),
  /** Vínculo no Prime (proprio, locado, emprestado); null fora do Prime. */
  vinculo: z.enum(VINCULOS_PRIME).nullable(),
  cartaoStatus: z.enum(CARTAO_STATUS),
  empresaId: z.uuid().nullable(),
  filial: refSchema,
  departamento: refSchema.nullable(),
  condutores: z.array(condutorVinculadoSchema),
  kmAtual: z.number().int(),
  revisao: revisaoRespostaSchema,
  crlv: crlvResumoSchema,
});
export type VeiculoGestao = z.output<typeof veiculoGestaoSchema>;

export const crlvMetadadosSchema = z.object({
  documentoId: z.uuid(),
  vencimento: z.string().nullable(),
  situacaoVencimento: z.enum(SITUACOES_VENCIMENTO_CRLV),
  /** Ano de exercício informado no envio. */
  exercicio: z.string().nullable(),
  liberado: z.boolean(),
  liberadoEm: z.date().nullable(),
  enviadoEm: z.date().nullable(),
  /** null = validade cadastrada, arquivo ainda não enviado. */
  sha256: z.string().nullable(),
  mimetype: z.string().nullable(),
});
export type CrlvMetadados = z.output<typeof crlvMetadadosSchema>;

export const fichaRespostaSchema = z.object({
  id: z.uuid(),
  placa: z.string(),
  marca: z.string(),
  modelo: z.string(),
  ano: z.number().int().nullable(),
  combustivel: z.enum(COMBUSTIVEIS).nullable(),
  capacidadeTanqueL: z.number().nullable(),
  situacao: z.enum(VEICULO_SITUACOES),
  frota: z.enum(FROTAS),
  vinculo: z.enum(VINCULOS_PRIME).nullable(),
  cartaoStatus: z.enum(CARTAO_STATUS),
  cartaoMotivo: z.string().nullable(),
  filial: refSchema,
  departamento: refSchema.nullable(),
  /** Última atualização pela carga do Prime (selo "Prime · atualizado há N h"). */
  primeAtualizadoEm: z.date().nullable(),
  kmAtual: z.number().int(),
  /** Hodômetro atual − menor km de abastecimento do mês (MT); null sem leitura no mês. */
  kmNoMes: z.number().int().nullable(),
  /** km/l dos abastecimentos aprovados dos últimos 90 dias (tanque cheio). */
  consumoKmL: z.number().nullable(),
  gastoCombustivelMes: z.number(),
  abastecimentosMes: z.number().int(),
  revisao: revisaoRespostaSchema,
  crlv: crlvResumoSchema.extend({ documento: crlvMetadadosSchema.nullable() }),
});
export type FichaResposta = z.output<typeof fichaRespostaSchema>;

export const condutorFichaSchema = z.object({
  pessoaId: z.uuid(),
  nome: z.string(),
  principal: z.boolean(),
  cargo: z.string().nullable(),
  /** Subunidade do Prime (centro de custo) da pessoa. */
  departamento: z.string().nullable(),
  /** Mascarados sem `dados_pessoais:ler`. Nunca CPF nem número da CNH. */
  telefones: z.array(z.string()),
  cnhValidade: z.string().nullable(),
  cnhSituacao: z.enum(CNH_SITUACOES),
  checklists90d: z.number().int(),
  abastecimentos90d: z.number().int(),
});
export type CondutorFicha = z.output<typeof condutorFichaSchema>;

export const vincularCondutoresSchema = z
  .object({
    condutorIds: z
      .array(z.uuid())
      .max(20, 'No máximo 20 condutores por veículo.')
      .refine((ids) => new Set(ids).size === ids.length, 'Condutor repetido na lista.'),
    principalId: z.uuid().optional(),
  })
  .refine((c) => !c.principalId || c.condutorIds.includes(c.principalId), {
    message: 'O principal precisa estar na lista de condutores.',
    path: ['principalId'],
  });
export type VincularCondutores = z.output<typeof vincularCondutoresSchema>;

export const filtrosLinhaDoTempoSchema = z.object({
  limite: z.coerce.number().int().min(1).max(100).default(25),
});
export type FiltrosLinhaDoTempo = z.output<typeof filtrosLinhaDoTempoSchema>;

export const eventoLinhaDoTempoSchema = z.object({
  em: z.date(),
  tipo: z.enum(TIPOS_EVENTO),
  texto: z.string(),
  href: z.string().optional(),
});
export type EventoLinhaDoTempo = z.output<typeof eventoLinhaDoTempoSchema>;

/** Campos de texto do multipart do CRLV (o arquivo vai no campo `arquivo`). */
export const enviarCrlvSchema = z.object({
  vencimento: diaSchema,
  exercicio: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'Exercício com 4 dígitos (ex.: 2026).')
    .optional(),
  /** R5: se informado, conferido com o arquivo. */
  sha256: sha256Schema.optional(),
});
export type EnviarCrlv = z.output<typeof enviarCrlvSchema>;

export const liberarCrlvSchema = z.object({ liberado: z.boolean() });
export type LiberarCrlv = z.output<typeof liberarCrlvSchema>;

export const intervaloRevisaoSchema = z.object({
  marca: z.string().trim().min(1).max(100),
  modelo: z.string().trim().min(1).max(100),
  intervaloKm: z.number().int().min(1000).max(100_000),
});
export type IntervaloRevisaoEntrada = z.output<typeof intervaloRevisaoSchema>;

export const intervaloRevisaoRespostaSchema = intervaloRevisaoSchema.extend({
  id: z.uuid(),
  atualizadoPor: z.string().nullable(),
  atualizadoEm: z.date(),
});
export type IntervaloRevisao = z.output<typeof intervaloRevisaoRespostaSchema>;
