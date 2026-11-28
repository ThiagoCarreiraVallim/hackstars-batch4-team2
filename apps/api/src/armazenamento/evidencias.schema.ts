// Foto/arquivo enviado em base64 no JSON (contrato do agente: modelos.py → Foto).
import { z } from 'zod';

/** ~10 MB de arquivo = ~13,4 MB em base64. */
export const TAMANHO_MAXIMO_EVIDENCIA = 10 * 1024 * 1024;

export const MIMETYPES_EVIDENCIA = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
] as const;

export const sha256Schema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-f0-9]{64}$/, 'SHA-256 em hexadecimal (64 caracteres)');

export const fotoBase64Schema = z.object({
  mimetype: z.enum(MIMETYPES_EVIDENCIA).default('image/jpeg'),
  /** Conteúdo em base64 (aceita o prefixo data:...;base64,). */
  base64: z
    .string()
    .min(1)
    .max(Math.ceil((TAMANHO_MAXIMO_EVIDENCIA * 4) / 3) + 100, 'Arquivo acima de 10 MB'),
  /** R5: SHA-256 do arquivo original, conferido pela API. */
  sha256: sha256Schema,
});
export type FotoBase64 = z.output<typeof fotoBase64Schema>;

/** O que fica no banco sobre a evidência gravada. */
export interface EvidenciaGravada {
  chave: string;
  sha256: string;
  mimetype: string;
  tamanhoBytes: number;
}
