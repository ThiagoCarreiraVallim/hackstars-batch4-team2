// DTOs da estrutura organizacional: empresas do grupo, filiais (cidade), departamentos e
// subunidades (regional, centro de custo / área do orçamento...). JSON em snake_case.
import {
  EMPRESAS,
  SUBUNIDADE_TIPOS,
  departamentoCodigoSchema,
  filialSchema,
  normalizarNomeDepartamento,
} from '@frota/domain';
import { z } from 'zod';
import { booleanoConsulta } from '../comum/consulta';

export const filtrosFiliaisSchema = z.object({
  empresaId: z.uuid().optional(),
  /** Trecho do nome ou da cidade. */
  busca: z.string().trim().min(1).max(50).optional(),
});
export type FiltrosFiliais = z.output<typeof filtrosFiliaisSchema>;

const f = filialSchema.shape;
export const criarFilialSchema = z.object({
  empresaId: z.uuid().nullable().optional(),
  nome: f.nome.trim().max(100),
  cidade: f.cidade.trim().max(100),
  uf: f.uf.toUpperCase().default('MT'),
});
export type CriarFilial = z.output<typeof criarFilialSchema>;

export const atualizarFilialSchema = z
  .object({
    empresaId: z.uuid().nullable(),
    nome: f.nome.trim().max(100),
    cidade: f.cidade.trim().max(100),
    uf: f.uf.toUpperCase(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo.');
export type AtualizarFilial = z.output<typeof atualizarFilialSchema>;

export const filtrosDepartamentosSchema = z.object({
  /** `incluir_inativos=1` traz também os descontinuados (exige `veiculos:editar`). */
  incluirInativos: booleanoConsulta.default(false),
});
export type FiltrosDepartamentos = z.output<typeof filtrosDepartamentosSchema>;

const MSG_NOME_DEPARTAMENTO = 'O nome do departamento tem de 2 a 60 caracteres.';
const nomeDepartamento = z
  .string()
  .transform(normalizarNomeDepartamento)
  .pipe(z.string().min(2, MSG_NOME_DEPARTAMENTO).max(60, MSG_NOME_DEPARTAMENTO));

export const criarDepartamentoSchema = z.object({ nome: nomeDepartamento });
export type CriarDepartamento = z.output<typeof criarDepartamentoSchema>;

export const atualizarDepartamentoSchema = z
  .object({
    nome: nomeDepartamento.optional(),
    ativo: z.boolean().optional(),
    /** Descontinuar departamento em uso exige `confirmar: true`. */
    confirmar: z.boolean().default(false),
  })
  .refine((v) => v.nome !== undefined || v.ativo !== undefined, 'Informe o nome ou o ativo.');
export type AtualizarDepartamento = z.output<typeof atualizarDepartamentoSchema>;

export const filtrosSubunidadesSchema = z.object({
  tipo: z.enum(SUBUNIDADE_TIPOS).optional(),
  filialId: z.uuid().optional(),
  paiId: z.uuid().optional(),
  ativo: booleanoConsulta.optional(),
});
export type FiltrosSubunidades = z.output<typeof filtrosSubunidadesSchema>;

const codigoSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{1,50}$/, 'Código: letras minúsculas, números e _ (até 50).');

export const criarSubunidadeSchema = z.object({
  tipo: z.enum(SUBUNIDADE_TIPOS),
  codigo: codigoSchema,
  nome: z.string().trim().min(1).max(100),
  paiId: z.uuid().nullable().optional(),
  filialId: z.uuid().nullable().optional(),
  ativo: z.boolean().default(true),
});
export type CriarSubunidade = z.output<typeof criarSubunidadeSchema>;

export const atualizarSubunidadeSchema = z
  .object({
    codigo: codigoSchema,
    nome: z.string().trim().min(1).max(100),
    paiId: z.uuid().nullable(),
    filialId: z.uuid().nullable(),
    ativo: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo.');
export type AtualizarSubunidade = z.output<typeof atualizarSubunidadeSchema>;

// --- respostas -------------------------------------------------------------------------

export const empresaRespostaSchema = z.object({
  id: z.uuid(),
  codigo: z.enum(EMPRESAS),
  nome: z.string(),
  filiais: z.number().int(),
  veiculos: z.number().int(),
  simulado: z.boolean(),
});
export type EmpresaResposta = z.output<typeof empresaRespostaSchema>;

/** Contrato do agente: backend/modelos.py › Filial (id, nome, cidade, uf, simulado). */
export const filialRespostaSchema = z.object({
  id: z.uuid(),
  empresaId: z.uuid().nullable(),
  nome: z.string(),
  cidade: z.string(),
  uf: z.string(),
  /** Unidade no Prime (ex.: "X01 - SERVICOS"); a cidade vem do mapa de unidades. */
  unidadePrime: z.string().nullable(),
  /** Veículos cadastrados na filial (todas as situações). */
  veiculos: z.number().int(),
  simulado: z.boolean(),
  criadoEm: z.date(),
  atualizadoEm: z.date(),
});
export type FilialResposta = z.output<typeof filialRespostaSchema>;

export const departamentoRespostaSchema = z.object({
  id: z.uuid(),
  codigo: departamentoCodigoSchema,
  nome: z.string(),
  ativo: z.boolean(),
  /** Pessoas ativas com este setor. */
  pessoas: z.number().int(),
  /** Veículos não inativos com este departamento. */
  veiculos: z.number().int(),
});
export type DepartamentoResposta = z.output<typeof departamentoRespostaSchema>;

export const subunidadeRespostaSchema = z.object({
  id: z.uuid(),
  tipo: z.enum(SUBUNIDADE_TIPOS),
  codigo: z.string(),
  nome: z.string(),
  paiId: z.uuid().nullable(),
  filialId: z.uuid().nullable(),
  ativo: z.boolean(),
  /** Veículos com este centro de custo. */
  veiculos: z.number().int(),
  simulado: z.boolean(),
  criadoEm: z.date(),
  atualizadoEm: z.date(),
});
export type SubunidadeResposta = z.output<typeof subunidadeRespostaSchema>;
