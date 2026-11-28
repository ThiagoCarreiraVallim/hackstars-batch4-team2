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
