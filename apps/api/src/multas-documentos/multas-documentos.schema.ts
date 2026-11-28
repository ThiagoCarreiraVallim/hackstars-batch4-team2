// Multas (F10) e documentos com vencimento (F12/F17): listagem, cadastro e prazos.
// A leitura do agente (GET /multas) fica em consultas-agente; aqui GET /multas/gestao.
import { DOCUMENTO_TIPOS, MULTA_STATUS } from '@frota/domain';
import { z } from 'zod';
import { diaSchema, paginacao, textoOpcional } from '../comum/consulta';

const vencimento = z.object({
  situacao: z.enum(['vencido', 'vencendo', 'em_dia', 'sem_data']),
  dias: z.number().int().nullable(),
  motivo: z.string(),
});
const naoVazio = (v: object) => Object.keys(v).length > 0;

export const filtrosMultasSchema = z.object({
  veiculoId: z.uuid().optional(),
  condutorId: z.uuid().optional(),
  status: z.enum(MULTA_STATUS).optional(),
  /** Só multas com prazo (indicação ou recurso) vencido ou vencendo. */
  prazo: z.enum(['alerta']).optional(),
  diasAlerta: z.coerce.number().int().min(0).max(365).default(7),
  ...paginacao,
});
export type FiltrosMultas = z.output<typeof filtrosMultasSchema>;

const camposMulta = {
  veiculoId: z.uuid(),
  condutorId: z.uuid().nullable(),
  dataInfracao: z.coerce.date(),
  codigoInfracao: textoOpcional(20),
  ait: textoOpcional(30),
  local: textoOpcional(200),
  descricao: z.string().trim().min(1).max(500),
  valor: z.number().nonnegative().max(1_000_000),
  prazoRecurso: diaSchema.nullable(),
  prazoIndicacao: diaSchema.nullable(),
  status: z.enum(MULTA_STATUS),
};
export const criarMultaSchema = z
  .object(camposMulta)
  .partial({
    condutorId: true,
    codigoInfracao: true,
    ait: true,
    local: true,
    prazoRecurso: true,
    prazoIndicacao: true,
  })
  .extend({ status: camposMulta.status.default('recebida') });
export type CriarMulta = z.output<typeof criarMultaSchema>;
export const atualizarMultaSchema = z
  .object(camposMulta)
  .partial()
  .refine(naoVazio, 'Informe ao menos um campo.');
export type AtualizarMulta = z.output<typeof atualizarMultaSchema>;

export const multaRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid(),
  placa: z.string(),
  condutorId: z.uuid().nullable(),
  dataInfracao: z.date(),
  codigoInfracao: z.string().nullable(),
  ait: z.string().nullable(),
  local: z.string().nullable(),
  descricao: z.string(),
  valor: z.number(),
  prazoRecurso: z.string().nullable(),
  prazoIndicacao: z.string().nullable(),
  /** O prazo mais próximo entre indicação e recurso (só multa recebida). */
  prazoSituacao: vencimento.nullable(),
  status: z.enum(MULTA_STATUS),
  simulado: z.boolean(),
});
export type MultaResposta = z.output<typeof multaRespostaSchema>;
export type MultaLinha = Omit<
  MultaResposta,
  'prazoRecurso' | 'prazoIndicacao' | 'prazoSituacao'
> & {
  prazoRecurso: Date | null;
  prazoIndicacao: Date | null;
};

export const filtrosDocumentosSchema = z.object({
  veiculoId: z.uuid().optional(),
  condutorId: z.uuid().optional(),
  tipo: z.enum(DOCUMENTO_TIPOS).optional(),
  /** Só documentos vencidos ou dentro do prazo de envio. */
  vencimento: z.enum(['vencido', 'vencendo', 'alerta', 'em_dia']).optional(),
  ...paginacao,
});
export type FiltrosDocumentos = z.output<typeof filtrosDocumentosSchema>;

const camposDocumento = {
  veiculoId: z.uuid().nullable(),
  condutorId: z.uuid().nullable(),
  tipo: z.enum(DOCUMENTO_TIPOS),
  descricao: textoOpcional(500),
  vencimento: diaSchema.nullable(),
  /** F17: dias antes do vencimento para mandar o documento novo. */
  prazoEnvioDias: z.number().int().min(0).max(365),
};
export const criarDocumentoSchema = z
  .object(camposDocumento)
  .partial({ veiculoId: true, condutorId: true, descricao: true, vencimento: true })
  .extend({ prazoEnvioDias: camposDocumento.prazoEnvioDias.default(30) })
  .refine((d) => !!d.veiculoId !== !!d.condutorId, {
    message: 'Informe veiculo_id ou condutor_id (um dos dois).',
    path: ['veiculoId'],
  });
export type CriarDocumento = z.output<typeof criarDocumentoSchema>;
export const atualizarDocumentoSchema = z
  .object(camposDocumento)
  .omit({ veiculoId: true, condutorId: true })
  .partial()
  .refine(naoVazio, 'Informe ao menos um campo.');
export type AtualizarDocumento = z.output<typeof atualizarDocumentoSchema>;

export const documentoRespostaSchema = z.object({
  id: z.uuid(),
  veiculoId: z.uuid().nullable(),
  placa: z.string().nullable(),
  condutorId: z.uuid().nullable(),
  tipo: z.enum(DOCUMENTO_TIPOS),
  descricao: z.string().nullable(),
  vencimento: z.string().nullable(),
  prazoEnvioDias: z.number().int(),
  situacaoVencimento: vencimento,
  /** Chave no storage; null = ainda não enviado. */
  enviado: z.boolean(),
  revisao: z.string(),
  simulado: z.boolean(),
});
export type DocumentoResposta = z.output<typeof documentoRespostaSchema>;
export type DocumentoLinha = Omit<DocumentoResposta, 'vencimento' | 'situacaoVencimento'> & {
  vencimento: Date | null;
};
