import { Armazenamento } from '../armazenamento/armazenamento';
import type { FotoBase64 } from '../armazenamento/evidencias.schema';

/** Storage em memória para testes. */
export class ArmazenamentoMemoria extends Armazenamento {
  readonly driver = 'memoria' as const;
  readonly objetos = new Map<string, { conteudo: Buffer; mimetype: string; sha256: string }>();

  async salvar(chave: string, conteudo: Buffer, mimetype: string, sha256: string) {
    this.objetos.set(chave, { conteudo, mimetype, sha256 });
  }

  async ler(chave: string) {
    return this.objetos.get(chave)?.conteudo ?? null;
  }
}

/** Foto falsa com o SHA-256 certo (o conteúdo é texto, basta para os testes). */
export async function fotoFalsa(
  texto = 'foto-simulada',
  mimetype: FotoBase64['mimetype'] = 'image/jpeg',
) {
  const { createHash } = await import('node:crypto');
  const conteudo = Buffer.from(texto);
  return {
    mimetype,
    base64: conteudo.toString('base64'),
    sha256: createHash('sha256').update(conteudo).digest('hex'),
  };
}
