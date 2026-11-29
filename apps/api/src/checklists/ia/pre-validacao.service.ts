// Pré-validação de uma foto logo depois da captura (#86) e o uso do token no envio final.
// Mesmas regras do worker (interpretarAnalise + decidirValidacao); nada é gravado na
// pré-validação. Sem token válido no envio, a foto segue para o worker (fallback).
import { createHash } from 'node:crypto';
import type { ValidacaoIaDetalhe } from '@frota/db';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { LimiteTentativas } from '../../acessos/limite-tentativas';
import type { Autenticado } from '../../auth/usuario-atual';
import type { Config } from '../../config/config';
import { CONFIG } from '../../core/tokens';
import { ClienteVisao, LIMITE_BYTES, MIMETYPES_VISAO, type AnaliseFoto } from './cliente-visao';
import { decidirValidacao } from './decidir-validacao';
import { interpretarAnalise } from './interpretar-analise';
import {
  LIMITE_POR_MINUTO,
  TEXTO_IA_DESLIGADA,
  TEXTO_LIMITE,
  TEXTO_SEM_ANALISE,
  TIMEOUT_PRE_VALIDACAO_MS,
  assinarToken,
  chaveDoToken,
  decisaoComToken,
  indefinida,
  textosParaCondutor,
  verificarToken,
  type ResultadoPreValidacao,
} from './pre-validacao';
import { PreValidacaoRepositorio } from './pre-validacao.repositorio';
import type { PreValidarFoto } from './pre-validacao.schema';
import { ValidacaoFotosRepositorio, type FotoReservada } from './validacao-fotos.repositorio';

export interface ArquivoPreValidacao {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

/** Foto já gravada no envio final, com o token da pré-validação (se houver). */
export interface FotoComToken extends Omit<FotoReservada, 'tentativas'> {
  validacaoToken?: string | null;
}

const sha256 = (b: Buffer) => createHash('sha256').update(b).digest('hex');

/** Sem resposta no prazo: `indefinida` (a AWS segue sozinha e o resultado é descartado). */
function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout>;
  const prazo = new Promise<null>((ok) => {
    timer = setTimeout(() => ok(null), ms);
  });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(timer));
}

@Injectable()
export class PreValidacaoService {
  private readonly log = new Logger(PreValidacaoService.name);
  private readonly limite: LimiteTentativas;
  private readonly chave: Buffer;
  private readonly ativa: boolean;

  constructor(
    private readonly repo: PreValidacaoRepositorio,
    private readonly validacao: ValidacaoFotosRepositorio,
    private readonly visao: ClienteVisao,
    @Inject(CONFIG) config: Config,
  ) {
    this.chave = chaveDoToken(config.API_SERVICE_TOKEN);
    this.ativa = config.VALIDACAO_IA_ATIVA;
    this.limite = new LimiteTentativas(LIMITE_POR_MINUTO, 60_000);
  }

  /** POST /checklists/fotos/pre-validacao. 429 acima de 30 por minuto por usuário. */
  async preValidar(
    arquivo: ArquivoPreValidacao | undefined,
    campos: PreValidarFoto,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<ResultadoPreValidacao> {
    if (!this.limite.registrar(usuario.usuarioId ?? usuario.logtoId ?? usuario.tipo)) {
      throw new HttpException(TEXTO_LIMITE, HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!arquivo?.buffer?.length) {
      throw new BadRequestException('Envie a foto no campo "arquivo".');
    }
    const posicao = campos.fotoExigidaId
      ? await this.repo.posicaoDaFotoExigida(campos.fotoExigidaId)
      : campos.posicao!;
    if (!posicao) throw new NotFoundException('Foto exigida não encontrada.');
    if (!this.ativa) return indefinida(TEXTO_IA_DESLIGADA);
    if (!MIMETYPES_VISAO.includes(arquivo.mimetype) || arquivo.buffer.length > LIMITE_BYTES) {
      return indefinida(TEXTO_SEM_ANALISE);
    }
    const hash = sha256(arquivo.buffer);
    const contexto = campos.veiculoId
      ? await this.repo.contextoVeiculo(campos.veiculoId, hash)
      : null;
    if (campos.veiculoId && !contexto) throw new NotFoundException('Veículo não encontrado.');

    let analise: AnaliseFoto | null;
    try {
      analise = await comPrazo(
        this.visao.analisar({
          imagem: { bytes: new Uint8Array(arquivo.buffer) },
          timeoutMs: TIMEOUT_PRE_VALIDACAO_MS,
        }),
        TIMEOUT_PRE_VALIDACAO_MS,
      );
    } catch (erro) {
      this.log.warn(`pré-validação sem resposta da IA (${(erro as Error).name ?? 'Error'})`);
      analise = null;
    }
    if (!analise) return indefinida(TEXTO_SEM_ANALISE);

    const kmAnterior = contexto?.kmAnterior ?? null;
    const leitura = interpretarAnalise(analise, posicao, { kmReferencia: kmAnterior });
    const decisao = decidirValidacao({
      leitura,
      qualidade: analise.qualidade,
      posicao,
      placaVeiculo: contexto?.placa ?? null,
      kmInformado: null,
      kmAnterior,
      repetida: contexto?.repetida ?? false,
    });
    const token = assinarToken(
      {
        sha256: hash,
        posicao,
        situacao: decisao.situacao,
        leitura,
        qualidade: analise.qualidade,
        rotulos: analise.rotulos,
      },
      this.chave,
      agora,
    );
    return { ...textosParaCondutor(decisao, posicao, analise.qualidade), validacaoToken: token };
  }

  /**
   * Envio final: cada foto com token válido (mesmo sha256 e posição, dentro dos 30 min) ganha a
   * validação na hora, com o contexto completo do checklist e sem chamar o Rekognition. As
   * outras ficam `pendente` para o worker. Devolve quantas foram validadas pelo token.
   */
  async aplicarTokens(fotos: FotoComToken[], agora = new Date()): Promise<number> {
    let aplicadas = 0;
    for (const { validacaoToken, ...foto } of fotos) {
      if (!validacaoToken) continue;
      const token = verificarToken(validacaoToken, this.chave, foto, agora);
      if (!token) continue;
      const reservada: FotoReservada = { ...foto, tentativas: 0 };
      try {
        const contexto = await this.validacao.contexto(reservada);
        if (!contexto) continue;
        const decisao = decisaoComToken(
          token,
          decidirValidacao({
            leitura: token.leitura,
            qualidade: token.qualidade,
            posicao: foto.posicao,
            placaVeiculo: contexto.placa,
            kmInformado: contexto.km,
            kmAnterior: contexto.kmAnterior,
            repetida: contexto.repetida,
          }),
        );
        const detalhe: ValidacaoIaDetalhe = {
          motivos: decisao.motivos,
          rotulos: token.rotulos,
          qualidade: token.qualidade,
          placa_lida: token.leitura.placaLida,
          km_lido: token.leitura.kmLido,
          km_anterior: contexto.kmAnterior,
          sha256: foto.sha256,
          provedor: 'rekognition',
        };
        await this.validacao.gravarResultado(
          reservada,
          { situacao: decisao.situacao, motivo: decisao.motivos[0]?.mensagem ?? 'ok', detalhe },
          agora,
        );
        aplicadas++;
      } catch (erro) {
        // a foto continua pendente: o worker valida
        this.log.warn(`foto ${foto.id}: token não aplicado (${(erro as Error).name ?? 'Error'})`);
      }
    }
    return aplicadas;
  }
}
