// Arquivos gerados para baixar logo depois (relatórios e gráficos do agente, #102). Vão para
// `relatorios/<usuario>/<uuid>.<ext>` no mesmo storage das evidências. Com S3 a URL é
// pré-assinada (15 min) e o lifecycle do bucket apaga o prefixo em 7 dias (Terraform,
// `modules/s3-evidencias`). Sem S3 (driver local), a URL aponta para
// `GET /arquivos/temporarios` com assinatura HMAC derivada do API_SERVICE_TOKEN e a mesma
// validade; o arquivo local não expira sozinho.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Config } from '../config/config';
import { CONFIG } from '../core/tokens';
import { Armazenamento, ArmazenamentoS3 } from './armazenamento';
import { sha256Hex } from './evidencias.service';

/** Validade da URL de download. */
export const VALIDADE_URL_S = 15 * 60;
export const PREFIXO_RELATORIOS = 'relatorios';
export const ROTA_LOCAL = '/arquivos/temporarios';

export interface NovoArquivoTemporario {
  /** Id de quem pediu (vai na chave: `relatorios/<dono>/...`). */
  dono: string;
  conteudo: Buffer;
  mimetype: string;
  /** Nome do download, com extensão. */
  nome: string;
}

export interface ArquivoPublicado {
  chave: string;
  url: string;
  nome: string;
  mimetype: string;
  tamanho: number;
  expira: Date;
}

/** Parâmetros da URL local assinada. */
export interface LinkLocal {
  chave: string;
  nome: string;
  tipo: string;
  expira: number;
  assinatura: string;
}

/** Trecho seguro para a chave do storage (minúsculas, dígitos e hífen). */
export function trechoChave(valor: string): string {
  const limpo = valor
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return limpo.slice(0, 64) || 'anonimo';
}

const extensao = (nome: string) => /\.([a-z0-9]{1,5})$/i.exec(nome)?.[1]?.toLowerCase() ?? 'bin';

@Injectable()
export class ArquivosTemporariosService {
  private readonly chaveHmac: Buffer;
  private readonly base: string;

  constructor(
    private readonly armazenamento: Armazenamento,
    @Inject(CONFIG) config: Config,
  ) {
    this.chaveHmac = createHmac('sha256', config.API_SERVICE_TOKEN)
      .update('frota:arquivo-temporario:v1')
      .digest();
    this.base = (config.API_PUBLIC_URL ?? `http://localhost:${config.PORT}`).replace(/\/+$/, '');
  }

  async publicar(a: NovoArquivoTemporario, agora = new Date()): Promise<ArquivoPublicado> {
    const chave = `${PREFIXO_RELATORIOS}/${trechoChave(a.dono)}/${randomUUID()}.${extensao(a.nome)}`;
    await this.armazenamento.salvar(chave, a.conteudo, a.mimetype, sha256Hex(a.conteudo));
    const expira = new Date(agora.getTime() + VALIDADE_URL_S * 1000);
    const url =
      this.armazenamento instanceof ArmazenamentoS3
        ? await this.armazenamento.urlTemporaria(chave, {
            nome: a.nome,
            mimetype: a.mimetype,
            segundos: VALIDADE_URL_S,
          })
        : this.urlLocal(chave, a.nome, a.mimetype, expira);
    return { chave, url, nome: a.nome, mimetype: a.mimetype, tamanho: a.conteudo.length, expira };
  }

  private assinar(chave: string, nome: string, tipo: string, expira: number): string {
    return createHmac('sha256', this.chaveHmac)
      .update(`${chave}\n${nome}\n${tipo}\n${expira}`)
      .digest('base64url');
  }

  urlLocal(chave: string, nome: string, tipo: string, expira: Date): string {
    const segundos = Math.floor(expira.getTime() / 1000);
    const q = new URLSearchParams({
      chave,
      nome,
      tipo,
      expira: String(segundos),
      assinatura: this.assinar(chave, nome, tipo, segundos),
    });
    return `${this.base}${ROTA_LOCAL}?${q.toString()}`;
  }

  /** Link local íntegro, do prefixo de relatórios e dentro da validade. */
  valido(l: LinkLocal, agora = new Date()): boolean {
    if (!l.chave.startsWith(`${PREFIXO_RELATORIOS}/`)) return false;
    if (l.expira * 1000 < agora.getTime()) return false;
    const esperada = Buffer.from(this.assinar(l.chave, l.nome, l.tipo, l.expira));
    const recebida = Buffer.from(l.assinatura);
    return esperada.length === recebida.length && timingSafeEqual(esperada, recebida);
  }

  ler(chave: string): Promise<Buffer | null> {
    return this.armazenamento.ler(chave);
  }
}
