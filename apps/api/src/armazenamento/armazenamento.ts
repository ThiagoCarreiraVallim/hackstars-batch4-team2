// Storage das evidências (fotos do checklist, km, cupom, chamado). R5: o banco guarda só a
// chave e o SHA-256; o arquivo fica aqui. Driver escolhido por STORAGE_DRIVER.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  type S3ClientConfig,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Config } from '../config/config';

export type DriverArmazenamento = 'local' | 's3' | 'memoria';

/** Porta do storage. Services dependem desta classe (token de DI). */
export abstract class Armazenamento {
  abstract readonly driver: DriverArmazenamento;
  /** Grava (sobrescreve) o objeto. `sha256` em hex, já conferido por quem chama. */
  abstract salvar(chave: string, conteudo: Buffer, mimetype: string, sha256: string): Promise<void>;
  /** null = não existe. */
  abstract ler(chave: string): Promise<Buffer | null>;
}

/** Chave relativa, sem `..`, sem barra inicial e só com caracteres seguros. */
export function validarChave(chave: string): string {
  if (!/^[a-z0-9][a-z0-9/_.-]*$/i.test(chave) || chave.split('/').includes('..')) {
    throw new Error(`Chave de storage inválida: ${chave}`);
  }
  return chave;
}

/** Disco local (desenvolvimento). */
export class ArmazenamentoLocal extends Armazenamento {
  readonly driver = 'local' as const;
  private readonly raiz: string;

  constructor(pasta: string) {
    super();
    this.raiz = resolve(pasta);
  }

  private caminho(chave: string) {
    const destino = resolve(this.raiz, validarChave(chave));
    if (!destino.startsWith(this.raiz + sep)) throw new Error('Chave fora da pasta do storage.');
    return destino;
  }

  async salvar(chave: string, conteudo: Buffer) {
    const destino = this.caminho(chave);
    await mkdir(dirname(destino), { recursive: true });
    await writeFile(destino, conteudo);
  }

  async ler(chave: string) {
    try {
      return await readFile(this.caminho(chave));
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw erro;
    }
  }
}

/** Como o arquivo baixa pela URL temporária (nome e tipo no download). */
export interface OpcoesUrlTemporaria {
  nome: string;
  mimetype: string;
  segundos: number;
}

/** Assina um GetObject (padrão: `getSignedUrl` do SDK com o próprio cliente). */
export type AssinarGet = (comando: GetObjectCommand, segundos: number) => Promise<string>;

/** Nome seguro para o Content-Disposition (sem aspas, barra invertida nem quebra de linha). */
export const nomeDownload = (nome: string) => nome.replace(/["\\\r\n]/g, '');

/** Bucket S3 (ou compatível). Sem chave de acesso, o SDK usa a role da instância. */
export class ArmazenamentoS3 extends Armazenamento {
  readonly driver = 's3' as const;
  private readonly assinar: AssinarGet;

  constructor(
    private readonly bucket: string,
    private readonly cliente: Pick<S3Client, 'send'>,
    assinar?: AssinarGet,
  ) {
    super();
    this.assinar =
      assinar ??
      ((comando, segundos) =>
        getSignedUrl(this.cliente as S3Client, comando, { expiresIn: segundos }));
  }

  /** URL pré-assinada de leitura (relatórios do agente, #102), com o nome do download. */
  urlTemporaria(chave: string, o: OpcoesUrlTemporaria): Promise<string> {
    return this.assinar(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: validarChave(chave),
        ResponseContentType: o.mimetype,
        ResponseContentDisposition: `attachment; filename="${nomeDownload(o.nome)}"`,
      }),
      o.segundos,
    );
  }

  async salvar(chave: string, conteudo: Buffer, mimetype: string, sha256: string) {
    await this.cliente.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: validarChave(chave),
        Body: conteudo,
        ContentType: mimetype,
        // o S3 confere a integridade na chegada (base64 do SHA-256)
        ChecksumSHA256: Buffer.from(sha256, 'hex').toString('base64'),
        ServerSideEncryption: 'AES256',
      }),
    );
  }

  async ler(chave: string) {
    try {
      const saida = await this.cliente.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: validarChave(chave) }),
      );
      if (!saida.Body) return null;
      return Buffer.from(await saida.Body.transformToByteArray());
    } catch (erro) {
      const nome = (erro as { name?: string }).name;
      if (nome === 'NoSuchKey' || nome === 'NotFound') return null;
      throw erro;
    }
  }
}

/** Opções do S3Client a partir da config (exportada para teste). */
export function opcoesS3(config: Config): S3ClientConfig {
  return {
    ...(config.S3_REGION && { region: config.S3_REGION }),
    ...(config.S3_ENDPOINT && { endpoint: config.S3_ENDPOINT, forcePathStyle: true }),
    ...(config.S3_ACCESS_KEY_ID &&
      config.S3_SECRET_ACCESS_KEY && {
        credentials: {
          accessKeyId: config.S3_ACCESS_KEY_ID,
          secretAccessKey: config.S3_SECRET_ACCESS_KEY,
        },
      }),
  };
}

export function criarArmazenamento(config: Config): Armazenamento {
  if (config.STORAGE_DRIVER === 's3') {
    return new ArmazenamentoS3(config.S3_BUCKET!, new S3Client(opcoesS3(config)));
  }
  return new ArmazenamentoLocal(config.STORAGE_DIR);
}
