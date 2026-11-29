// Cliente de visão das fotos do checklist: AWS Rekognition (DetectLabels com IMAGE_PROPERTIES
// + DetectText). A resposta é validada com zod (R7) e normalizada em AnaliseFoto; o resto do
// código não conhece o formato da AWS.
import {
  DetectLabelsCommand,
  DetectTextCommand,
  RekognitionClient,
  type Image,
  type RekognitionClientConfig,
} from '@aws-sdk/client-rekognition';
import { z } from 'zod';
import { opcoesS3 } from '../../armazenamento/armazenamento';
import type { Config } from '../../config/config';

const de0a100 = z.number().min(0).max(100);

export const analiseFotoSchema = z.object({
  rotulos: z.array(z.object({ nome: z.string().min(1), confianca: de0a100 })),
  qualidade: z.object({ brilho: de0a100, nitidez: de0a100, contraste: de0a100 }),
  /** Só as linhas (TextDetections do tipo LINE). Não vão para o banco nem para o log. */
  textos: z.array(z.object({ texto: z.string(), confianca: de0a100 })),
});
export type AnaliseFoto = z.output<typeof analiseFotoSchema>;

/** Bytes da foto (até 5 MB) ou o objeto no S3 (mesma região do Rekognition, até 15 MB). */
export type ImagemAnalise = { bytes: Uint8Array } | { s3: { bucket: string; chave: string } };

/** Porta do cliente de visão (token de DI). */
export abstract class ClienteVisao {
  /** `timeoutMs`: limite desta chamada (sem ele, o padrão do cliente). */
  abstract analisar(entrada: { imagem: ImagemAnalise; timeoutMs?: number }): Promise<AnaliseFoto>;
}

/** Falha do provedor (rede, throttling, 5xx, resposta inválida): o worker tenta de novo. */
export class ErroVisao extends Error {
  constructor(
    readonly codigo: 'indisponivel' | 'resposta_invalida',
    message: string,
  ) {
    super(message);
    this.name = 'ErroVisao';
  }
}

export const LIMITE_BYTES = 5 * 1024 * 1024;
export const LIMITE_S3 = 15 * 1024 * 1024;
/** O Rekognition só lê JPEG e PNG. */
export const MIMETYPES_VISAO = ['image/jpeg', 'image/png'];
export const TIMEOUT_MS = 15_000;

const respostaLabels = z.object({
  Labels: z
    .array(z.object({ Name: z.string(), Confidence: z.number() }))
    .nullish()
    .transform((v) => v ?? []),
  ImageProperties: z.object({
    Quality: z.object({ Brightness: z.number(), Sharpness: z.number(), Contrast: z.number() }),
  }),
});

const respostaTexto = z.object({
  TextDetections: z
    .array(z.object({ DetectedText: z.string(), Type: z.string(), Confidence: z.number() }))
    .nullish()
    .transform((v) => v ?? []),
});

/** Junta as duas respostas da AWS numa AnaliseFoto. Formato inesperado: ErroVisao. */
export function normalizarRespostas(labels: unknown, texto: unknown): AnaliseFoto {
  const l = respostaLabels.safeParse(labels);
  const t = respostaTexto.safeParse(texto);
  if (!l.success || !t.success) {
    throw new ErroVisao('resposta_invalida', 'Resposta inválida do Rekognition.');
  }
  const q = l.data.ImageProperties.Quality;
  const analise = analiseFotoSchema.safeParse({
    rotulos: l.data.Labels.map((r) => ({ nome: r.Name, confianca: r.Confidence })),
    qualidade: { brilho: q.Brightness, nitidez: q.Sharpness, contraste: q.Contrast },
    textos: t.data.TextDetections.filter((d) => d.Type === 'LINE').map((d) => ({
      texto: d.DetectedText,
      confianca: d.Confidence,
    })),
  });
  if (!analise.success) {
    throw new ErroVisao('resposta_invalida', 'Resposta inválida do Rekognition.');
  }
  return analise.data;
}

const imagemAws = (imagem: ImagemAnalise): Image =>
  'bytes' in imagem
    ? { Bytes: imagem.bytes }
    : { S3Object: { Bucket: imagem.s3.bucket, Name: imagem.s3.chave } };

export class RekognitionVisao extends ClienteVisao {
  constructor(
    private readonly cliente: Pick<RekognitionClient, 'send'>,
    private readonly timeoutMs = TIMEOUT_MS,
  ) {
    super();
  }

  async analisar({
    imagem,
    timeoutMs = this.timeoutMs,
  }: {
    imagem: ImagemAnalise;
    timeoutMs?: number;
  }): Promise<AnaliseFoto> {
    const Image = imagemAws(imagem);
    let respostas: [unknown, unknown];
    try {
      respostas = await Promise.all([
        this.cliente.send(
          new DetectLabelsCommand({
            Image,
            Features: ['GENERAL_LABELS', 'IMAGE_PROPERTIES'],
            MaxLabels: 30,
            MinConfidence: 60,
          }),
          { abortSignal: AbortSignal.timeout(timeoutMs) },
        ),
        this.cliente.send(new DetectTextCommand({ Image }), {
          abortSignal: AbortSignal.timeout(timeoutMs),
        }),
      ]);
    } catch (erro) {
      // só o nome do erro da AWS (ThrottlingException, TimeoutError...), nunca a imagem
      const nome = (erro as { name?: string }).name ?? 'Error';
      throw new ErroVisao('indisponivel', `Rekognition indisponível (${nome}).`);
    }
    return normalizarRespostas(...respostas);
  }
}

export interface FotoParaVisao {
  chave: string;
  mimetype: string;
  tamanhoBytes: number | null;
}

export type ImagemPreparada =
  | { tipo: 'imagem'; imagem: ImagemAnalise }
  | { tipo: 'sem_analise'; codigo: 'arquivo_grande' | 'formato_nao_suportado' | 'arquivo_ausente' };

/**
 * Bucket para mandar `S3Object` (sem baixar a foto): só com STORAGE_DRIVER=s3 na AWS (sem
 * S3_ENDPOINT) e o bucket na mesma região do Rekognition. Senão, null (vão os bytes).
 */
export function bucketParaVisao(config: Config): string | null {
  return config.STORAGE_DRIVER === 's3' &&
    config.S3_BUCKET &&
    !config.S3_ENDPOINT &&
    config.S3_REGION === config.REKOGNITION_REGION
    ? config.S3_BUCKET
    : null;
}

/** Decide como a foto vai ao Rekognition, ou por que ela fica para a revisão humana. */
export async function prepararImagem(
  foto: FotoParaVisao,
  { bucket, ler }: { bucket: string | null; ler: (chave: string) => Promise<Buffer | null> },
): Promise<ImagemPreparada> {
  if (!MIMETYPES_VISAO.includes(foto.mimetype)) {
    return { tipo: 'sem_analise', codigo: 'formato_nao_suportado' };
  }
  if (bucket) {
    if ((foto.tamanhoBytes ?? 0) > LIMITE_S3)
      return { tipo: 'sem_analise', codigo: 'arquivo_grande' };
    return { tipo: 'imagem', imagem: { s3: { bucket, chave: foto.chave } } };
  }
  if ((foto.tamanhoBytes ?? 0) > LIMITE_BYTES) {
    return { tipo: 'sem_analise', codigo: 'arquivo_grande' };
  }
  const bytes = await ler(foto.chave);
  if (!bytes) return { tipo: 'sem_analise', codigo: 'arquivo_ausente' };
  if (bytes.length > LIMITE_BYTES) return { tipo: 'sem_analise', codigo: 'arquivo_grande' };
  return { tipo: 'imagem', imagem: { bytes: new Uint8Array(bytes) } };
}

/** Mesmas credenciais do S3 (ou a cadeia padrão do SDK), na região do Rekognition. */
export function opcoesRekognition(config: Config): RekognitionClientConfig {
  const { credentials } = opcoesS3(config);
  return { region: config.REKOGNITION_REGION, ...(credentials && { credentials }) };
}

export function criarClienteVisao(config: Config): ClienteVisao {
  return new RekognitionVisao(new RekognitionClient(opcoesRekognition(config)));
}
