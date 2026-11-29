import { createHash } from 'node:crypto';
import { BadRequestException, Injectable, PayloadTooLargeException } from '@nestjs/common';
import { Armazenamento } from './armazenamento';
import {
  TAMANHO_MAXIMO_EVIDENCIA,
  type EvidenciaGravada,
  type FotoBase64,
} from './evidencias.schema';

const EXTENSOES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'application/pdf': 'pdf',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
};

export const sha256Hex = (conteudo: Buffer) => createHash('sha256').update(conteudo).digest('hex');

/** `<tipo>/<id do registro>/<sha256>.<ext>`: endereçado pelo conteúdo (R5). */
export function chaveEvidencia(tipo: string, registroId: string, sha256: string, mimetype: string) {
  return `${tipo}/${registroId}/${sha256}.${EXTENSOES[mimetype] ?? 'bin'}`;
}

/** Converte base64 em bytes. Recusa vazio e caractere fora do alfabeto base64. */
export function decodificarBase64(base64: string): Buffer {
  const limpo = base64.replace(/^data:[^;,]+;base64,/, '').replace(/\s+/g, '');
  if (!limpo || !/^[A-Za-z0-9+/_-]+={0,2}$/.test(limpo)) {
    throw new BadRequestException('Foto em base64 inválida.');
  }
  return Buffer.from(limpo, 'base64');
}

/**
 * Grava evidências no storage depois de conferir o SHA-256 (R5). Se o hash informado não
 * bate com o conteúdo, recusa (arquivo corrompido ou trocado no caminho).
 */
@Injectable()
export class EvidenciasService {
  constructor(private readonly armazenamento: Armazenamento) {}

  async gravarBase64(
    tipo: string,
    registroId: string,
    foto: FotoBase64,
  ): Promise<EvidenciaGravada> {
    return this.gravar(
      tipo,
      registroId,
      decodificarBase64(foto.base64),
      foto.mimetype,
      foto.sha256,
    );
  }

  async gravar(
    tipo: string,
    registroId: string,
    conteudo: Buffer,
    mimetype: string,
    sha256Informado?: string,
  ): Promise<EvidenciaGravada> {
    if (conteudo.length === 0) throw new BadRequestException('Arquivo vazio.');
    if (conteudo.length > TAMANHO_MAXIMO_EVIDENCIA) {
      throw new PayloadTooLargeException('Arquivo acima de 10 MB.');
    }
    const sha256 = sha256Hex(conteudo);
    if (sha256Informado && sha256Informado.toLowerCase() !== sha256) {
      throw new BadRequestException('SHA-256 informado não confere com o arquivo.');
    }
    const chave = chaveEvidencia(tipo, registroId, sha256, mimetype);
    await this.armazenamento.salvar(chave, conteudo, mimetype, sha256);
    return { chave, sha256, mimetype, tamanhoBytes: conteudo.length };
  }

  ler(chave: string): Promise<Buffer | null> {
    return this.armazenamento.ler(chave);
  }
}
