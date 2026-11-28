// Entidades do domínio como schemas zod (validação na borda, R7) + tipos inferidos.
// O schema do banco (@frota/db) espelha estes enums; um teste lá garante que não divergem.
import { z } from 'zod';
import { PLACA_REGEX, normalizarPlaca } from './placa';

const id = z.uuid();
const dataHora = z.coerce.date();

export const CONTRATO_TIPOS = ['proprio', 'localiza', 'transamerica'] as const;
export const VEICULO_SITUACOES = ['ativo', 'manutencao', 'bloqueado', 'inativo'] as const;
export const DEPARTAMENTOS = ['servicos', 'comercial', 'pecas', 'administrativo'] as const;
export const CHAMADO_STATUS = [
  'aberto',
  'em_andamento',
  'aguardando',
  'resolvido',
  'cancelado',
] as const;
export const PRIORIDADES = ['baixa', 'media', 'alta', 'critica'] as const;
export const MANUTENCAO_TIPOS = [
  'preventiva',
  'corretiva',
  'revisao',
  'pneus',
  'sinistro',
] as const;
export const MULTA_STATUS = [
  'recebida',
  'condutor_identificado',
  'em_recurso',
  'paga',
  'cancelada',
] as const;
export const DOCUMENTO_TIPOS = [
  'crlv',
  'ipva',
  'licenciamento',
  'seguro',
  'fatura',
  'nota_fiscal',
  'outro',
] as const;
export const POSICOES_FOTO = [
  'frente',
  'traseira',
  'lateral_esquerda',
  'lateral_direita',
  'painel_hodometro',
  'pneus',
  'para_brisa',
] as const;

export const placaSchema = z
  .string()
  .transform(normalizarPlaca)
  .pipe(z.string().regex(PLACA_REGEX, 'Placa inválida'));

export const filialSchema = z.object({
  id,
  nome: z.string().min(1),
  cidade: z.string().min(1),
  uf: z.string().length(2),
});

export const departamentoSchema = z.object({
  id,
  codigo: z.enum(DEPARTAMENTOS),
  nome: z.string().min(1),
});

export const condutorSchema = z.object({
  id,
  nome: z.string().min(1),
  /** Dado pessoal (LGPD): exibir com mascararCpf. */
  cpf: z.string().regex(/^\d{11}$/),
  /** Dado pessoal (LGPD): exibir com mascararCnh. */
  cnh: z.string().regex(/^\d{11}$/),
  cnhValidade: z.coerce.date(),
  filialId: id,
  ativo: z.boolean(),
});

export const veiculoSchema = z.object({
  id,
  placa: placaSchema,
  marca: z.string().min(1),
  modelo: z.string().min(1),
  ano: z.number().int().min(1990).max(2100),
  filialId: id,
  departamentoId: id,
  condutorId: id.nullable(),
  situacao: z.enum(VEICULO_SITUACOES),
  kmAtual: z.number().int().nonnegative(),
});

export const contratoSchema = z.object({
  id,
  veiculoId: id,
  tipo: z.enum(CONTRATO_TIPOS),
  inicio: z.coerce.date(),
  fim: z.coerce.date().nullable(),
  valorMensal: z.number().nonnegative().nullable(),
  franquiaKmMensal: z.number().int().nonnegative().nullable(),
  /** Franquia de pneus prevista no contrato da locadora (F09). */
  franquiaPneus: z.number().int().nonnegative().nullable(),
});

export const fotoEvidenciaSchema = z.object({
  posicao: z.enum(POSICOES_FOTO),
  url: z.string().min(1),
  /** R5: hash SHA-256 (hex) do arquivo original. */
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  capturadaEm: dataHora,
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
});

export const checklistSchema = z.object({
  id,
  veiculoId: id,
  condutorId: id,
  realizadoEm: dataHora,
  km: z.number().int().nonnegative(),
  itens: z.array(
    z.object({
      item: z.string().min(1),
      status: z.enum(['ok', 'nok']),
      observacao: z.string().optional(),
    }),
  ),
  fotos: z.array(fotoEvidenciaSchema),
  assinaturaUrl: z.string().nullable(),
});

export const chamadoSchema = z.object({
  id,
  veiculoId: id.nullable(),
  abertoPor: z.string().min(1),
  canal: z.enum(['whatsapp', 'formulario', 'web']),
  categoria: z.string().min(1),
  prioridade: z.enum(PRIORIDADES),
  status: z.enum(CHAMADO_STATUS),
  slaHoras: z.number().int().positive(),
  responsavel: z.string().nullable(),
  descricao: z.string().min(1),
  abertoEm: dataHora,
});

export const manutencaoSchema = z.object({
  id,
  veiculoId: id,
  tipo: z.enum(MANUTENCAO_TIPOS),
  descricao: z.string().min(1),
  prestador: z.string().nullable(),
  custo: z.number().nonnegative(),
  km: z.number().int().nonnegative().nullable(),
  data: z.coerce.date(),
});

export const multaSchema = z.object({
  id,
  veiculoId: id,
  condutorId: id.nullable(),
  dataInfracao: dataHora,
  codigoInfracao: z.string().nullable(),
  descricao: z.string().min(1),
  valor: z.number().nonnegative(),
  prazoRecurso: z.coerce.date().nullable(),
  status: z.enum(MULTA_STATUS),
});

export const documentoSchema = z.object({
  id,
  veiculoId: id.nullable(),
  tipo: z.enum(DOCUMENTO_TIPOS),
  descricao: z.string().nullable(),
  vencimento: z.coerce.date().nullable(),
  url: z.string().min(1),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});

export type ContratoTipo = (typeof CONTRATO_TIPOS)[number];
export type VeiculoSituacao = (typeof VEICULO_SITUACOES)[number];
export type DepartamentoCodigo = (typeof DEPARTAMENTOS)[number];
export type Filial = z.infer<typeof filialSchema>;
export type Departamento = z.infer<typeof departamentoSchema>;
export type Condutor = z.infer<typeof condutorSchema>;
export type Veiculo = z.infer<typeof veiculoSchema>;
export type Contrato = z.infer<typeof contratoSchema>;
export type FotoEvidencia = z.infer<typeof fotoEvidenciaSchema>;
export type Checklist = z.infer<typeof checklistSchema>;
export type Chamado = z.infer<typeof chamadoSchema>;
export type Manutencao = z.infer<typeof manutencaoSchema>;
export type Multa = z.infer<typeof multaSchema>;
export type Documento = z.infer<typeof documentoSchema>;
