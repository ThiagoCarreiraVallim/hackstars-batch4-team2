// RekognitionVisao com `send` falso: nenhuma chamada à AWS. Respostas sintéticas.
import { DetectLabelsCommand, DetectTextCommand } from '@aws-sdk/client-rekognition';
import { describe, expect, it, vi } from 'vitest';
import { configTeste } from '../../__fixtures__/config';
import {
  ErroVisao,
  LIMITE_BYTES,
  RekognitionVisao,
  bucketParaVisao,
  criarClienteVisao,
  normalizarRespostas,
  opcoesRekognition,
  prepararImagem,
} from './cliente-visao';

const LABELS = {
  Labels: [
    { Name: 'Car', Confidence: 98.5, Instances: [] },
    { Name: 'Wheel', Confidence: 91 },
  ],
  ImageProperties: { Quality: { Brightness: 72.1, Sharpness: 55, Contrast: 40 } },
};
const TEXTO = {
  TextDetections: [
    { DetectedText: 'ABC1D23', Type: 'LINE', Confidence: 99.9 },
    { DetectedText: 'ABC1D23', Type: 'WORD', Confidence: 99.9 },
  ],
};

function sendFalso(labels: unknown = LABELS, texto: unknown = TEXTO) {
  return vi.fn(async (comando: unknown, _opcoes?: unknown) =>
    comando instanceof DetectLabelsCommand ? labels : texto,
  );
}

const S3 = {
  STORAGE_DRIVER: 's3',
  S3_BUCKET: 'evidencias-teste',
  S3_REGION: 'us-east-1',
  REKOGNITION_REGION: 'us-east-1',
};

describe('RekognitionVisao', () => {
  it('S3Object quando bucket e região batem: DetectLabels com IMAGE_PROPERTIES + DetectText', async () => {
    const send = sendFalso();
    const visao = new RekognitionVisao({ send } as never);
    const bucket = bucketParaVisao(configTeste(S3));
    const preparada = await prepararImagem(
      { chave: 'checklists/c1/a.jpg', mimetype: 'image/jpeg', tamanhoBytes: 8 * 1024 * 1024 },
      { bucket, ler: vi.fn() },
    );
    expect(preparada.tipo).toBe('imagem');
    if (preparada.tipo !== 'imagem') return;
    const analise = await visao.analisar({ imagem: preparada.imagem });

    const [labels, texto] = send.mock.calls.map((c) => c[0]) as [
      DetectLabelsCommand,
      DetectTextCommand,
    ];
    expect(labels).toBeInstanceOf(DetectLabelsCommand);
    expect(labels.input).toEqual({
      Image: { S3Object: { Bucket: 'evidencias-teste', Name: 'checklists/c1/a.jpg' } },
      Features: ['GENERAL_LABELS', 'IMAGE_PROPERTIES'],
      MaxLabels: 30,
      MinConfidence: 60,
    });
    expect(texto).toBeInstanceOf(DetectTextCommand);
    expect(send.mock.calls[0]![1]).toMatchObject({ abortSignal: expect.any(AbortSignal) });
    expect(analise).toEqual({
      rotulos: [
        { nome: 'Car', confianca: 98.5 },
        { nome: 'Wheel', confianca: 91 },
      ],
      qualidade: { brilho: 72.1, nitidez: 55, contraste: 40 },
      textos: [{ texto: 'ABC1D23', confianca: 99.9 }],
    });
  });

  it('Bytes quando a região do bucket é outra (ou o storage é local)', async () => {
    expect(bucketParaVisao(configTeste({ ...S3, S3_REGION: 'sa-east-1' }))).toBeNull();
    expect(bucketParaVisao(configTeste())).toBeNull();
    expect(
      bucketParaVisao(configTeste({ ...S3, S3_ENDPOINT: 'http://minio.local:9000' })),
    ).toBeNull();
    const ler = vi.fn().mockResolvedValue(Buffer.from('foto'));
    const preparada = await prepararImagem(
      { chave: 'checklists/c1/a.png', mimetype: 'image/png', tamanhoBytes: 4 },
      { bucket: null, ler },
    );
    expect(ler).toHaveBeenCalledWith('checklists/c1/a.png');
    const send = sendFalso();
    await new RekognitionVisao({ send } as never).analisar({
      imagem: (preparada as { imagem: { bytes: Uint8Array } }).imagem,
    });
    const input = (send.mock.calls[0]![0] as DetectLabelsCommand).input;
    expect(Buffer.from(input.Image!.Bytes!).toString()).toBe('foto');
  });

  it('timeoutMs por chamada: a AWS que demora mais vira ErroVisao indisponivel', async () => {
    const send = vi.fn(
      (_cmd: unknown, { abortSignal }: { abortSignal: AbortSignal }) =>
        new Promise((_, falhar) =>
          abortSignal.addEventListener('abort', () => falhar(abortSignal.reason as Error)),
        ),
    );
    const visao = new RekognitionVisao({ send } as never);
    await expect(
      visao.analisar({ imagem: { bytes: new Uint8Array([1]) }, timeoutMs: 5 }),
    ).rejects.toMatchObject({
      codigo: 'indisponivel',
      message: expect.stringContaining('Timeout'),
    });
  });

  it('acima de 5 MB sem S3: arquivo_grande sem chamar a AWS nem ler o arquivo', async () => {
    const ler = vi.fn();
    expect(
      await prepararImagem(
        { chave: 'a.jpg', mimetype: 'image/jpeg', tamanhoBytes: LIMITE_BYTES + 1 },
        { bucket: null, ler },
      ),
    ).toEqual({ tipo: 'sem_analise', codigo: 'arquivo_grande' });
    expect(ler).not.toHaveBeenCalled();
    // tamanho desconhecido no banco: confere depois de ler
    const grande = vi.fn().mockResolvedValue(Buffer.alloc(LIMITE_BYTES + 1));
    expect(
      await prepararImagem(
        { chave: 'a.jpg', mimetype: 'image/jpeg', tamanhoBytes: null },
        { bucket: null, ler: grande },
      ),
    ).toEqual({ tipo: 'sem_analise', codigo: 'arquivo_grande' });
  });

  it('formato sem suporte (HEIC/WebP) e arquivo ausente ficam para a gestão', async () => {
    const ler = vi.fn().mockResolvedValue(null);
    expect(
      await prepararImagem(
        { chave: 'a', mimetype: 'image/heic', tamanhoBytes: 1 },
        { bucket: 'b', ler },
      ),
    ).toEqual({ tipo: 'sem_analise', codigo: 'formato_nao_suportado' });
    expect(
      await prepararImagem(
        { chave: 'a', mimetype: 'image/jpeg', tamanhoBytes: 1 },
        { bucket: null, ler },
      ),
    ).toEqual({ tipo: 'sem_analise', codigo: 'arquivo_ausente' });
  });

  it('resposta inválida → ErroVisao resposta_invalida', async () => {
    const semQualidade = new RekognitionVisao({ send: sendFalso({ Labels: [] }) } as never);
    await expect(
      semQualidade.analisar({ imagem: { bytes: new Uint8Array([1]) } }),
    ).rejects.toMatchObject({ name: 'ErroVisao', codigo: 'resposta_invalida' });
    expect(() =>
      normalizarRespostas(
        { ...LABELS, ImageProperties: { Quality: { Brightness: 150, Sharpness: 1, Contrast: 1 } } },
        TEXTO,
      ),
    ).toThrow(ErroVisao);
    expect(() => normalizarRespostas(LABELS, { TextDetections: 'x' })).toThrow(ErroVisao);
    // listas ausentes viram vazias
    expect(normalizarRespostas({ ImageProperties: LABELS.ImageProperties }, {})).toMatchObject({
      rotulos: [],
      textos: [],
    });
  });

  it('erro da AWS (throttling, rede) → ErroVisao indisponivel, só com o nome do erro', async () => {
    const erro = Object.assign(new Error('Rate exceeded para a conta 123'), {
      name: 'ThrottlingException',
    });
    const visao = new RekognitionVisao({ send: vi.fn().mockRejectedValue(erro) } as never);
    const falha = await visao
      .analisar({ imagem: { bytes: new Uint8Array([1]) } })
      .catch((e: ErroVisao) => e);
    expect(falha).toMatchObject({ codigo: 'indisponivel' });
    expect((falha as Error).message).toBe('Rekognition indisponível (ThrottlingException).');
  });
});

describe('opcoesRekognition', () => {
  it('credenciais do S3, sem endpoint, na região do Rekognition', () => {
    const opcoes = opcoesRekognition(
      configTeste({
        S3_REGION: 'sa-east-1',
        S3_ENDPOINT: 'http://minio.local:9000',
        S3_ACCESS_KEY_ID: 'AKIATESTE',
        S3_SECRET_ACCESS_KEY: 'segredo-teste',
      }),
    );
    expect(opcoes).toEqual({
      region: 'us-east-1',
      credentials: { accessKeyId: 'AKIATESTE', secretAccessKey: 'segredo-teste' },
    });
    expect(opcoesRekognition(configTeste({ REKOGNITION_REGION: 'eu-west-1' }))).toEqual({
      region: 'eu-west-1',
    });
    expect(criarClienteVisao(configTeste())).toBeInstanceOf(RekognitionVisao);
  });
});
