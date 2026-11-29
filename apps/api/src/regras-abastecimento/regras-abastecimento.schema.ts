// F14: regras de abastecimento editáveis (janela, intervalo, máximo por dia, faixas de km/l)
// e capacidade do tanque por modelo (regra 2 do Prime).
import { REGRA_ESCOPOS } from '@frota/domain';
import { z } from 'zod';
import { booleanoConsulta } from '../comum/consulta';

const hora = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Use HH:MM (00:00 a 23:59).')
  .transform((v) => v.slice(0, 5));

const faixa = z
  .object({ min: z.number().positive().max(50), max: z.number().positive().max(50) })
  .refine((f) => f.min < f.max, { message: 'min deve ser menor que max.', path: ['max'] });

export const faixasKmLSchema = z.object({
  gasolina: faixa.optional(),
  etanol: faixa.optional(),
  diesel: faixa.optional(),
});

const campos = {
  horaInicio: hora,
  horaFim: hora,
  fusoHorario: z.string().trim().min(1).max(50),
  /** Regra 4: minutos entre abastecimentos do mesmo condutor e veículo. */
  intervaloMinimoMin: z.number().int().min(0).max(1440),
  /** Regra 6: máximo por dia. */
  maxPorDia: z.number().int().min(1).max(20),
  faixasKmL: faixasKmLSchema,
  ativo: z.boolean(),
};

export const criarRegraSchema = z
  .object({
    escopo: z.enum(REGRA_ESCOPOS).default('geral'),
    filialId: z.uuid().nullable().default(null),
    veiculoId: z.uuid().nullable().default(null),
    horaInicio: campos.horaInicio.default('05:00'),
    horaFim: campos.horaFim.default('21:00'),
    fusoHorario: campos.fusoHorario.default('America/Cuiaba'),
    intervaloMinimoMin: campos.intervaloMinimoMin.default(120),
    maxPorDia: campos.maxPorDia.default(3),
    faixasKmL: faixasKmLSchema.default({}),
    ativo: z.boolean().default(true),
  })
  .refine((r) => r.horaInicio < r.horaFim, {
    message: 'hora_inicio deve ser antes de hora_fim.',
    path: ['horaFim'],
  })
  .refine(
    (r) =>
      (r.escopo === 'geral' && !r.filialId && !r.veiculoId) ||
      (r.escopo === 'filial' && !!r.filialId && !r.veiculoId) ||
      (r.escopo === 'veiculo' && !!r.veiculoId && !r.filialId),
    {
      message: 'geral: sem filial nem veículo; filial: só filial_id; veiculo: só veiculo_id.',
      path: ['escopo'],
    },
  );
export type CriarRegra = z.output<typeof criarRegraSchema>;

/** Escopo e alvo não mudam: para outro alvo, crie outra regra. Editar sobe a versão. */
export const atualizarRegraSchema = z
  .object(campos)
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo.');
export type AtualizarRegra = z.output<typeof atualizarRegraSchema>;

export const filtrosRegrasSchema = z.object({
  escopo: z.enum(REGRA_ESCOPOS).optional(),
  filialId: z.uuid().optional(),
  veiculoId: z.uuid().optional(),
  ativo: booleanoConsulta.optional(),
});
export type FiltrosRegras = z.output<typeof filtrosRegrasSchema>;

export const vigenteSchema = z.object({ veiculoId: z.uuid() });

export const regraRespostaSchema = z.object({
  id: z.uuid(),
  escopo: z.enum(REGRA_ESCOPOS),
  filialId: z.uuid().nullable(),
  veiculoId: z.uuid().nullable(),
  horaInicio: z.string(),
  horaFim: z.string(),
  fusoHorario: z.string(),
  intervaloMinimoMin: z.number().int(),
  maxPorDia: z.number().int(),
  faixasKmL: faixasKmLSchema,
  ativo: z.boolean(),
  versao: z.number().int(),
  atualizadoPor: z.string().nullable(),
  /** Nome de quem alterou por último (usuarios.nome pelo `sub`); null = seed, agente ou sem cadastro. */
  atualizadoPorNome: z.string().nullable(),
  simulado: z.boolean(),
  criadoEm: z.date(),
  atualizadoEm: z.date(),
});
export type RegraResposta = z.output<typeof regraRespostaSchema>;

// --- tanques por modelo ----------------------------------------------------------------

export const filtrosTanquesSchema = z.object({
  /** Trecho da marca ou do modelo. */
  busca: z.string().trim().min(1).max(50).optional(),
});
export type FiltrosTanques = z.output<typeof filtrosTanquesSchema>;

export const criarTanqueSchema = z.object({
  marca: z.string().trim().min(1).max(50),
  modelo: z.string().trim().min(1).max(80),
  capacidadeL: z.number().positive().max(500),
});
export type CriarTanque = z.output<typeof criarTanqueSchema>;

export const atualizarTanqueSchema = criarTanqueSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo.');
export type AtualizarTanque = z.output<typeof atualizarTanqueSchema>;

export const tanqueRespostaSchema = z.object({
  id: z.uuid(),
  marca: z.string(),
  modelo: z.string(),
  capacidadeL: z.number(),
  /** Veículos desse modelo cadastrados. */
  veiculos: z.number().int(),
  simulado: z.boolean(),
  criadoEm: z.date(),
  atualizadoEm: z.date(),
});
export type TanqueResposta = z.output<typeof tanqueRespostaSchema>;

// --- capacidade do tanque por veículo (F14) ------------------------------------------

export const filtrosTanquesVeiculosSchema = z.object({
  /** Trecho da placa (com ou sem hífen), da marca ou do modelo. */
  busca: z.string().trim().min(1).max(50).optional(),
  filialId: z.uuid().optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  porPagina: z.coerce.number().int().min(1).max(100).default(40),
});
export type FiltrosTanquesVeiculos = z.output<typeof filtrosTanquesVeiculosSchema>;

/** null = usa a capacidade do modelo (tanques_modelo). */
export const capacidadeVeiculoSchema = z.object({
  capacidadeTanqueL: z
    .number({ error: 'Informe a capacidade em litros ou null.' })
    .min(20, 'Tanque com pelo menos 20 L.')
    .max(500, 'Tanque com no máximo 500 L.')
    .nullable(),
});
export type CapacidadeVeiculo = z.output<typeof capacidadeVeiculoSchema>;

export const tanqueVeiculoSchema = z.object({
  veiculoId: z.uuid(),
  placa: z.string(),
  marca: z.string(),
  modelo: z.string(),
  /** Do veículo (sobrepõe o modelo). */
  capacidadeVeiculoL: z.number().nullable(),
  capacidadeModeloL: z.number().nullable(),
  /** A que vale: do veículo, senão a do modelo. */
  capacidadeEfetivaL: z.number().nullable(),
});
export type TanqueVeiculo = z.output<typeof tanqueVeiculoSchema>;

export const listaTanquesVeiculosSchema = z.object({
  itens: z.array(tanqueVeiculoSchema),
  total: z.number().int(),
});
export type ListaTanquesVeiculos = z.output<typeof listaTanquesVeiculosSchema>;
