import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { configTeste } from '../__fixtures__/config';
import {
  ArmazenamentoLocal,
  ArmazenamentoS3,
  criarArmazenamento,
  opcoesS3,
  validarChave,
} from './armazenamento';

const SHA = 'a'.repeat(64);

describe('validarChave', () => {
  it('aceita chave relativa e recusa travessia', () => {
    expect(validarChave('checklists/abc/foto.jpg')).toBe('checklists/abc/foto.jpg');
    expect(() => validarChave('../etc/passwd')).toThrow();
    expect(() => validarChave('/absoluta')).toThrow();
    expect(() => validarChave('a/../../b')).toThrow();
  });
});

describe('ArmazenamentoLocal', () => {
  let pasta: string;
  beforeAll(async () => {
    pasta = await mkdtemp(join(tmpdir(), 'frota-storage-'));
  });
  afterAll(() => rm(pasta, { recursive: true, force: true }));

  it('grava, lê e devolve null quando não existe', async () => {
    const local = new ArmazenamentoLocal(pasta);
    await local.salvar('km/v1/x.jpg', Buffer.from('oi'));
    expect((await local.ler('km/v1/x.jpg'))?.toString()).toBe('oi');
    expect(await local.ler('km/v1/nao.jpg')).toBeNull();
    expect(local.driver).toBe('local');
  });

  it('propaga erro que não é "não existe"', async () => {
    const local = new ArmazenamentoLocal(pasta);
    await local.salvar('pasta/arquivo.jpg', Buffer.from('x'));
    await expect(local.ler('pasta')).rejects.toBeTruthy(); // EISDIR
  });
});

describe('ArmazenamentoS3', () => {
  it('PutObject com checksum, tipo e criptografia', async () => {
    const send = vi.fn().mockResolvedValue({});
    const s3 = new ArmazenamentoS3('bucket', { send } as never);
    await s3.salvar('checklists/c1/x.jpg', Buffer.from('oi'), 'image/jpeg', SHA);
    const comando = send.mock.calls[0]![0] as PutObjectCommand;
    expect(comando).toBeInstanceOf(PutObjectCommand);
    expect(comando.input).toMatchObject({
      Bucket: 'bucket',
      Key: 'checklists/c1/x.jpg',
      ContentType: 'image/jpeg',
      ChecksumSHA256: Buffer.from(SHA, 'hex').toString('base64'),
      ServerSideEncryption: 'AES256',
    });
  });

  it('GetObject: conteúdo, sem corpo e NoSuchKey', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ Body: { transformToByteArray: async () => Buffer.from('oi') } })
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NoSuchKey' }))
      .mockRejectedValueOnce(new Error('rede'));
    const s3 = new ArmazenamentoS3('bucket', { send } as never);
    expect((await s3.ler('a.jpg'))?.toString()).toBe('oi');
    expect(send.mock.calls[0]![0]).toBeInstanceOf(GetObjectCommand);
    expect(await s3.ler('a.jpg')).toBeNull();
    expect(await s3.ler('a.jpg')).toBeNull();
    await expect(s3.ler('a.jpg')).rejects.toThrow('rede');
  });

  it('urlTemporaria: GetObject assinado com nome e tipo do download', async () => {
    const assinar = vi.fn().mockResolvedValue('https://assinada');
    const s3 = new ArmazenamentoS3('bucket', { send: vi.fn() } as never, assinar);
    const url = await s3.urlTemporaria('relatorios/u1/a.xlsx', {
      nome: 'rel"at\\orio\n.xlsx',
      mimetype: 'application/pdf',
      segundos: 900,
    });
    expect(url).toBe('https://assinada');
    const [comando, segundos] = assinar.mock.calls[0]!;
    expect(comando.input).toEqual({
      Bucket: 'bucket',
      Key: 'relatorios/u1/a.xlsx',
      ResponseContentType: 'application/pdf',
      ResponseContentDisposition: 'attachment; filename="relatorio.xlsx"',
    });
    expect(segundos).toBe(900);
  });

  it('urlTemporaria sem assinador injetado usa o SDK (assinatura local, sem rede)', async () => {
    const { S3Client } = await import('@aws-sdk/client-s3');
    const cliente = new S3Client({
      region: 'sa-east-1',
      credentials: { accessKeyId: 'AKIATESTE', secretAccessKey: 'segredo-de-teste' },
    });
    const url = await new ArmazenamentoS3('bucket', cliente).urlTemporaria('relatorios/a.pdf', {
      nome: 'a.pdf',
      mimetype: 'application/pdf',
      segundos: 900,
    });
    expect(url).toContain('relatorios/a.pdf');
    expect(url).toContain('X-Amz-Expires=900');
    expect(url).toContain('X-Amz-Signature=');
  });

  it('opções: role da instância sem chave; endpoint compatível com path style', () => {
    const role = opcoesS3(
      configTeste({ STORAGE_DRIVER: 's3', S3_BUCKET: 'b', S3_REGION: 'sa-east-1' }),
    );
    expect(role).toEqual({ region: 'sa-east-1' });
    const minio = opcoesS3(
      configTeste({
        S3_BUCKET: 'b',
        S3_ENDPOINT: 'http://localhost:9000',
        S3_ACCESS_KEY_ID: 'k',
        S3_SECRET_ACCESS_KEY: 's',
      }),
    );
    expect(minio).toMatchObject({
      endpoint: 'http://localhost:9000',
      forcePathStyle: true,
      credentials: { accessKeyId: 'k', secretAccessKey: 's' },
    });
  });
});

describe('criarArmazenamento', () => {
  it('escolhe pelo STORAGE_DRIVER', () => {
    expect(criarArmazenamento(configTeste()).driver).toBe('local');
    expect(
      criarArmazenamento(
        configTeste({ STORAGE_DRIVER: 's3', S3_BUCKET: 'b', S3_REGION: 'sa-east-1' }),
      ).driver,
    ).toBe('s3');
  });
});
