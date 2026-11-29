// DTOs de condutores (cadastro único da pessoa, tabela `condutores`). Leitura para as telas
// de gestão; a gravação pelo agente fica no módulo de pessoas. CPF/CNH saem mascarados.
import { PAPEIS } from '@frota/domain';
import { z } from 'zod';
import { booleanoConsulta, paginacao } from '../comum/consulta';

export const SITUACOES_CNH = ['vencida', 'vencendo', 'alerta', 'em_dia'] as const;

export const filtrosCondutoresSchema = z.object({
  filialId: z.uuid().optional(),
  /** Setor da pessoa (C4). */
  departamentoId: z.uuid().optional(),
  papel: z.enum(PAPEIS).optional(),
  ativo: booleanoConsulta.optional(),
  /** Trecho do nome. */
  busca: z.string().trim().min(1).max(80).optional(),
  /** alerta = vencida ou vencendo. */
  cnh: z.enum(SITUACOES_CNH).optional(),
  /** Antecedência do alerta "vencendo", em dias. */
  diasAlerta: z.coerce.number().int().min(0).max(365).default(30),
  /** Pede CPF/CNH sem máscara (só vale com o escopo dados_pessoais:ler). */
  revelar: booleanoConsulta.default(false),
  ...paginacao,
});
export type FiltrosCondutores = z.output<typeof filtrosCondutoresSchema>;

export const detalheCondutorSchema = filtrosCondutoresSchema.pick({
  diasAlerta: true,
  revelar: true,
});
export type ConsultaDetalheCondutor = z.output<typeof detalheCondutorSchema>;

const alertaCnhSchema = z.object({
  situacao: z.enum(['vencido', 'vencendo', 'em_dia', 'sem_data']),
  dias: z.number().int().nullable(),
  motivo: z.string(),
});

export const condutorRespostaSchema = z.object({
  id: z.uuid(),
  nome: z.string(),
  /** Mascarado (***.456.789-**) salvo com revelar=true e o escopo; null = sem CPF. */
  cpf: z.string().nullable(),
  /** Mascarado (*******8901) salvo com revelar=true e o escopo. */
  cnh: z.string().nullable(),
  cnhValidade: z.string().nullable().describe('AAAA-MM-DD'),
  alertaCnh: alertaCnhSchema,
  filialId: z.uuid(),
  filial: z.string().nullable(),
  /** Setor da pessoa (C4); null = sem setor. */
  departamentoId: z.uuid().nullable(),
  telefone: z.string().nullable(),
  email: z.string().nullable(),
  papel: z.enum(PAPEIS),
  ativo: z.boolean(),
  cadastroBloqueado: z.boolean(),
  motivoBloqueio: z.string().nullable(),
  exigirDocumentacao: z.boolean(),
  /** Placas dos veículos em que é condutor fixo. */
  veiculos: z.array(z.object({ id: z.uuid(), placa: z.string() })),
  simulado: z.boolean(),
});
export type CondutorResposta = z.output<typeof condutorRespostaSchema>;

/** Linha do repositório: CPF/CNH em claro e validade como Date (o service mascara). */
export type CondutorLinha = Omit<CondutorResposta, 'cnhValidade' | 'alertaCnh'> & {
  cnhValidade: Date | null;
};
