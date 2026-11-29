// Importação das planilhas do cliente (F02): prévia de erros (aplicar=false) e gravação
// (aplicar=true, mesmo arquivo). Campos do multipart chegam como texto.
import { IMPORTACAO_FONTES, IMPORTACAO_SITUACOES } from '@frota/domain';
import { VALORES_PLANILHA } from '@frota/integrations';
import { z } from 'zod';
import { booleanoConsulta, paginacao } from '../comum/consulta';

export const FONTES_PLANILHA = [
  'planilha_frota',
  'planilha_orcamento',
  'planilha_pessoas',
  'planilha_unidades',
] as const;
export type FontePlanilha = (typeof FONTES_PLANILHA)[number];
export const VALORES_ENVIO = VALORES_PLANILHA;

export const enviarImportacaoSchema = z
  .object({
    fonte: z.enum(FONTES_PLANILHA),
    /** false = só prévia (nada é gravado além do registro da importação). */
    aplicar: booleanoConsulta.default(false),
    /** Orçamento: ano dos valores e filial (unidade) da planilha. */
    ano: z.coerce.number().int().min(2020).max(2100).optional(),
    filialId: z.uuid().optional(),
    /** Orçamento sem a linha "P R D": o valor único de cada área é previsto ou realizado. */
    valores: z.enum(VALORES_PLANILHA).default('previsto'),
    /** Base de pessoas: empresa do grupo dona da planilha. */
    empresaId: z.uuid().optional(),
  })
  .refine((v) => v.fonte !== 'planilha_orcamento' || (v.ano !== undefined && !!v.filialId), {
    message: 'Para planilha_orcamento informe ano e filial_id.',
    path: ['ano'],
  })
  .refine((v) => v.fonte !== 'planilha_pessoas' || !!v.empresaId, {
    message: 'Para planilha_pessoas informe empresa_id.',
    path: ['empresaId'],
  });
export type EnviarImportacao = z.output<typeof enviarImportacaoSchema>;

export const fonteModeloSchema = z.enum(FONTES_PLANILHA, {
  message: `fonte deve ser uma de: ${FONTES_PLANILHA.join(', ')}.`,
});

export const filtrosImportacoesSchema = z.object({
  fonte: z.enum(IMPORTACAO_FONTES).optional(),
  ...paginacao,
});
export type FiltrosImportacoes = z.output<typeof filtrosImportacoesSchema>;

export interface ArquivoEnviado {
  originalname: string;
  buffer: Buffer;
  size: number;
  mimetype: string;
}

export const importacaoRespostaSchema = z.object({
  id: z.uuid(),
  fonte: z.enum(IMPORTACAO_FONTES),
  situacao: z.enum(IMPORTACAO_SITUACOES),
  arquivoNome: z.string(),
  sha256: z.string(),
  competencia: z.date().nullable(),
  linhasTotal: z.number().int(),
  linhasValidas: z.number().int(),
  linhasErro: z.number().int(),
  linhasDuplicadas: z.number().int(),
  erros: z.array(
    z.object({ linha: z.number(), placa: z.string().optional(), mensagem: z.string() }),
  ),
  enviadoPor: z.string(),
  criadoEm: z.date(),
});
export type ImportacaoResposta = z.output<typeof importacaoRespostaSchema>;

export interface ResultadoAplicacao {
  criados: number;
  atualizados: number;
  avisos: string[];
}
