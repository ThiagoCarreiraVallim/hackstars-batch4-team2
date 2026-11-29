// Cliente de visão falso (nunca chama a AWS): AnaliseFoto programável por foto. A foto é
// reconhecida pelo conteúdo (bytes em texto) ou pela chave do S3. Dados sintéticos.
import { ClienteVisao, ErroVisao, type AnaliseFoto, type ImagemAnalise } from '../cliente-visao';

export const QUALIDADE_BOA = { brilho: 70, nitidez: 60, contraste: 50 };

/** Foto externa com veículo (e a placa, se informada). */
export const analiseVeiculo = (placa?: string, extra: Partial<AnaliseFoto> = {}): AnaliseFoto => ({
  rotulos: [
    { nome: 'Car', confianca: 98 },
    { nome: 'Wheel', confianca: 90 },
  ],
  qualidade: QUALIDADE_BOA,
  textos: placa ? [{ texto: placa, confianca: 99 }] : [],
  ...extra,
});

/** Painel com o hodômetro (e o km lido, se informado). */
export const analisePainel = (km?: string, extra: Partial<AnaliseFoto> = {}): AnaliseFoto => ({
  rotulos: [{ nome: 'Speedometer', confianca: 95 }],
  qualidade: QUALIDADE_BOA,
  textos: km ? [{ texto: km, confianca: 99 }] : [],
  ...extra,
});

/** Nada reconhecível (ex.: foto do chão). */
export const analiseVazia = (extra: Partial<AnaliseFoto> = {}): AnaliseFoto => ({
  rotulos: [{ nome: 'Asphalt', confianca: 90 }],
  qualidade: QUALIDADE_BOA,
  textos: [],
  ...extra,
});

const identificar = (imagem: ImagemAnalise) =>
  'bytes' in imagem ? Buffer.from(imagem.bytes).toString() : imagem.s3.chave;

export class ClienteVisaoFalso extends ClienteVisao {
  /** Por conteúdo da foto (texto dos bytes) ou chave do S3. */
  readonly respostas = new Map<string, AnaliseFoto>();
  /** Sem resposta programada. */
  padrao: AnaliseFoto = analiseVazia();
  /** Quantas chamadas ainda falham (erro do Rekognition). */
  falhas = 0;
  readonly chamadas: ImagemAnalise[] = [];

  programar(id: string, analise: AnaliseFoto) {
    this.respostas.set(id, analise);
    return this;
  }

  async analisar({ imagem }: { imagem: ImagemAnalise }): Promise<AnaliseFoto> {
    this.chamadas.push(imagem);
    if (this.falhas > 0) {
      this.falhas--;
      throw new ErroVisao('indisponivel', 'Rekognition indisponível (ThrottlingException).');
    }
    return this.respostas.get(identificar(imagem)) ?? this.padrao;
  }
}
