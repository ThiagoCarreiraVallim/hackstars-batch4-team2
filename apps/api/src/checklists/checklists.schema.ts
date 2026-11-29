// Checklist (F03): o condutor manda as fotos e os itens com problema; o checklist LIBERA o
// veículo na hora (cartão travado por checklist vencido volta a liberar) e a gestão revisa
// depois (R10). Contrato do agente: modelos.py → NovoChecklist / Checklist.
import {
  CHECKLIST_PRAZO_SITUACOES,
  CHECKLIST_SEMANA_STATUS,
  ORIGENS,
  REVISAO_SITUACOES,
  VALIDACAO_IA_SITUACOES,
} from '@frota/domain';
import { z } from 'zod';
import { fotoBase64Schema, sha256Schema } from '../armazenamento/evidencias.schema';
import { idMensagemSchema } from '../atendimentos/atendimentos.schema';
import { kmSchema } from '../km-registros/km-registros.schema';

/** Token da pré-validação (#86); formato conferido no service. */
const validacaoTokenSchema = z.string().trim().min(1).max(8000);

const posicaoSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9_]{1,50}$/, 'posição em snake_case, ex.: lateral_direita');

export const fotoChecklistSchema = fotoBase64Schema.extend({
  /** Sem posição: segue a ordem das fotos exigidas do modelo (frente, lateral direita...). */
  posicao: posicaoSchema.optional(),
  capturadaEm: z.coerce.date().optional(),
  latitude: z.number().min(-90).max(90).nullish(),
  longitude: z.number().min(-180).max(180).nullish(),
  /** Token de POST /checklists/fotos/pre-validacao: válido, grava a validação sem o worker. */
  validacaoToken: validacaoTokenSchema.nullish(),
});
export type FotoChecklist = z.output<typeof fotoChecklistSchema>;

export const criarChecklistSchema = z.object({
  veiculoId: z.uuid(),
  condutorId: z.uuid(),
  /** Padrão: o modelo obrigatório ativo mais recente (C1 semanal). */
  modeloId: z.uuid().optional(),
  /** Sem km: usa o km atual do veículo. */
  km: kmSchema.nullish(),
  /** Atalho do WhatsApp: só o que tem problema. */
  itensNok: z.array(z.string().trim().min(1).max(200)).max(100).default([]),
  itens: z
    .array(
      z.object({
        item: z.string().trim().min(1).max(200),
        status: z.enum(['ok', 'nok']),
        observacao: z.string().trim().max(500).optional(),
      }),
    )
    .max(200)
    .default([]),
  /** Respostas livres por item (texto, número, nível), em lista para não mexer na caixa. */
  respostas: z
    .array(
      z.object({
        item: z.string().trim().min(1).max(100),
        valor: z.union([z.string(), z.number(), z.boolean()]),
      }),
    )
    .max(200)
    .default([]),
  observacoes: z.string().trim().max(4000).nullish(),
  fotos: z.array(fotoChecklistSchema).max(12).default([]),
  /** PWA offline: quando foi feito de verdade. Padrão: agora. */
  realizadoEm: z.coerce.date().optional(),
  latitude: z.number().min(-90).max(90).nullish(),
  longitude: z.number().min(-180).max(180).nullish(),
  origem: z.enum(ORIGENS).default('web'),
  idMensagem: idMensagemSchema.optional(),
  atendimentoId: z.uuid().nullish(),
  /** PWA (#86): quantas pré-validações deram reprovada antes do envio (só vai para a auditoria). */
  preValidacoesReprovadas: z.number().int().min(0).max(1000).optional(),
});
export type CriarChecklist = z.output<typeof criarChecklistSchema>;

/** Campos do multipart de POST /checklists/:id/fotos (o arquivo vai em `arquivo`). */
export const enviarFotoSchema = z.object({
  posicao: posicaoSchema,
  sha256: sha256Schema.optional(),
  capturadaEm: z.coerce.date().optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  validacaoToken: validacaoTokenSchema.optional(),
});
export type EnviarFoto = z.output<typeof enviarFotoSchema>;

export const filtrosChecklistsSchema = z.object({
  revisao: z.enum(REVISAO_SITUACOES).optional(),
  veiculoId: z.uuid().optional(),
  condutorId: z.uuid().optional(),
  desde: z.coerce.date().optional(),
  limite: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});
export type FiltrosChecklists = z.output<typeof filtrosChecklistsSchema>;

export const revisarChecklistSchema = z.object({
  situacao: z.enum(['aprovado', 'recusado']),
  observacao: z.string().trim().min(1).max(2000).optional(),
  /** Danos apontados pela gestão (viram linhas em `danos`, já aprovadas). */
  danos: z
    .array(
      z.object({
        descricao: z.string().trim().min(1).max(1000),
        posicao: posicaoSchema.optional(),
        checklistFotoId: z.uuid().optional(),
      }),
    )
    .max(20)
    .default([]),
});
export type RevisarChecklist = z.output<typeof revisarChecklistSchema>;

export const fotoRespostaSchema = z.object({
  id: z.uuid(),
  posicao: z.string(),
  sha256: z.string(),
  mimetype: z.string(),
  tamanhoBytes: z.number().int().nullable(),
  capturadaEm: z.date(),
  validacaoIa: z.enum(VALIDACAO_IA_SITUACOES),
  revisao: z.enum(REVISAO_SITUACOES),
  /** Download (autenticado) do arquivo. */
  url: z.string(),
});
export type FotoResposta = z.output<typeof fotoRespostaSchema>;

export const danoRespostaSchema = z.object({
  id: z.uuid(),
  posicao: z.string().nullable(),
  descricao: z.string(),
  checklistFotoId: z.uuid().nullable(),
  condutorId: z.uuid().nullable(),
  revisao: z.enum(REVISAO_SITUACOES),
  vistoEm: z.date(),
});
export type DanoResposta = z.output<typeof danoRespostaSchema>;

/** O que aconteceu com o cartão (null = nada a fazer). */
export const liberacaoSchema = z.object({
  cartao: z.enum(['liberado', 'mantido']),
  motivo: z.string(),
  prime: z.boolean(),
});

export const checklistRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid(),
  veiculoPlaca: z.string().nullable(),
  condutorId: z.uuid(),
  condutorNome: z.string().nullable(),
  modeloId: z.uuid().nullable(),
  modeloVersao: z.number().int().nullable(),
  realizadoEm: z.date(),
  km: z.number().int().nullable(),
  itens: z.array(
    z.object({
      item: z.string(),
      status: z.enum(['ok', 'nok']),
      observacao: z.string().optional(),
    }),
  ),
  itensNok: z.array(z.string()),
  observacoes: z.string().nullable(),
  origem: z.enum(ORIGENS),
  idMensagem: z.string().nullable(),
  atendimentoId: z.uuid().nullable(),
  revisao: z.enum(REVISAO_SITUACOES),
  revisadoPor: z.string().nullable(),
  revisadoEm: z.date().nullable(),
  revisaoObservacao: z.string().nullable(),
  /** F04/C2: entrega em relação ao prazo semanal (independe da revisão R10). */
  prazoSituacao: z.enum(CHECKLIST_PRAZO_SITUACOES),
  aprovacaoAte: z.date().nullable(),
  aprovadoEm: z.date().nullable(),
  aprovadoPor: z.string().nullable(),
  /** Recusa da gestão (`prazoSituacao = recusado`): não conta como entrega. */
  recusadoEm: z.date().nullable(),
  recusadoPor: z.string().nullable(),
  motivoRecusa: z.string().nullable(),
  fotos: z.array(fotoRespostaSchema),
  danos: z.array(danoRespostaSchema),
  /** Só no POST: o que aconteceu com o cartão (null = nada a fazer). */
  liberacao: liberacaoSchema.nullable().optional(),
  /** Só no POST: chamados abertos pelas respostas Sim/Não, com o protocolo do C5. */
  chamadosAbertos: z
    .array(z.object({ id: z.uuid(), categoria: z.string(), protocolo: z.string().nullable() }))
    .optional(),
});
export type ChecklistResposta = z.output<typeof checklistRespostaSchema>;
export type ChamadoAberto = NonNullable<ChecklistResposta['chamadosAbertos']>[number];
export type Liberacao = z.output<typeof liberacaoSchema>;

// --- C2: checklist semanal ---------------------------------------------------------------

export const filtrosSemanaSchema = z.object({
  filialId: z.uuid().optional(),
  /** Id do departamento. */
  departamento: z.uuid().optional(),
  veiculoId: z.uuid().optional(),
});
export type FiltrosSemana = z.output<typeof filtrosSemanaSchema>;

export const linhaSemanaSchema = z.object({
  veiculoId: z.uuid(),
  placa: z.string(),
  modelo: z.string(),
  departamento: z.string().nullable(),
  /** Condutor fixo + posses abertas, sem repetição (sem CPF/CNH). */
  usuarios: z.array(z.object({ pessoaId: z.uuid(), nome: z.string() })),
  status: z.enum(CHECKLIST_SEMANA_STATUS),
  prazo: z.date(),
  ultimoChecklistEm: z.date().nullable(),
  aprovacaoAte: z.date().nullable(),
  /** Aditivo ao C2: o checklist mais recente do veículo. */
  checklistId: z.uuid().nullable(),
  /** Aditivo ao C2: posições do último checklist com foto recusada pela IA (#53). */
  fotosRefazer: z.array(z.string()),
  /** Aditivo ao C2: checklist recusado pela gestão e ainda não refeito (null = nenhum). */
  recusa: z.object({ checklistId: z.uuid(), motivo: z.string(), recusadoEm: z.date() }).nullable(),
});
export type LinhaSemana = z.output<typeof linhaSemanaSchema>;

export const aprovarChecklistSchema = z.object({
  /** Obrigatório pelo token de serviço (agente): o gestor que aprovou no WhatsApp. */
  pessoaId: z.uuid().optional(),
  origem: z.enum(['web', 'whatsapp']).default('web'),
  idMensagem: idMensagemSchema.optional(),
  observacao: z.string().trim().max(500).optional(),
});
export type AprovarChecklist = z.output<typeof aprovarChecklistSchema>;

export const aprovacaoRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid(),
  placa: z.string(),
  prazoSituacao: z.enum(CHECKLIST_PRAZO_SITUACOES),
  aprovadoEm: z.date().nullable(),
  aprovadoPor: z.string().nullable(),
  liberacao: liberacaoSchema.nullable(),
});
export type AprovacaoResposta = z.output<typeof aprovacaoRespostaSchema>;

export const recusarChecklistSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(5, 'Informe o motivo da recusa (mínimo de 5 caracteres).')
    .max(500, 'Motivo com no máximo 500 caracteres.'),
});
export type RecusarChecklist = z.output<typeof recusarChecklistSchema>;

export const recusaRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid(),
  placa: z.string(),
  prazoSituacao: z.literal('recusado'),
  recusadoEm: z.date(),
  recusadoPor: z.string(),
  motivoRecusa: z.string(),
  /** Situação da semana do veículo depois da recusa. */
  status: z.enum(CHECKLIST_SEMANA_STATUS),
  /** `bloqueado` = o prazo já passou e o cartão foi bloqueado agora. */
  cartao: z.enum(['bloqueado', 'falhou']).nullable(),
});
export type RecusaResposta = z.output<typeof recusaRespostaSchema>;
