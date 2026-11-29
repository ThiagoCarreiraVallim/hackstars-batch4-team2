// Validação das fotos do checklist por IA (F03): o worker chama `processarLote`; a rota
// GET /checklists/:id/validacao chama `consultar`. Quem decide no fim é a gestão (R10).
import { can } from '@frota/auth';
import type { ValidacaoIaDetalhe } from '@frota/db';
import { ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EvidenciasService } from '../../armazenamento/evidencias.service';
import type { Autenticado } from '../../auth/usuario-atual';
import type { Config } from '../../config/config';
import { CONFIG } from '../../core/tokens';
import { AvisoFoto, idEventoFotoReprovada } from './aviso-foto';
import { ClienteVisao, bucketParaVisao, prepararImagem } from './cliente-visao';
import { decidirValidacao } from './decidir-validacao';
import { interpretarAnalise } from './interpretar-analise';
import type { SituacaoApi, ValidacaoChecklist } from './validacao.schema';
import {
  MAXIMO_TENTATIVAS,
  ValidacaoFotosRepositorio,
  type ChecklistValidacao,
  type FotoReservada,
  type FotoValidacao,
} from './validacao-fotos.repositorio';

/** Fotos por rodada do worker. */
export const LOTE = 3;
/** Espera da retentativa: 30 s × 2^tentativas. */
export const ESPERA_BASE_MS = 30_000;

/** Por que a IA não validou (a foto continua `pendente` para a revisão humana). */
export const MENSAGENS_SEM_IA: Record<string, string> = {
  ia_indisponivel: 'A validação automática não respondeu. A gestão vai conferir a foto.',
  arquivo_grande: 'A foto é grande demais para a validação automática. A gestão vai conferir.',
  formato_nao_suportado: 'Formato de foto sem validação automática. A gestão vai conferir.',
  arquivo_ausente: 'O arquivo da foto não foi encontrado. A gestão vai conferir.',
};

const SITUACAO_API: Record<FotoValidacao['validacaoIa'], SituacaoApi> = {
  pendente: 'pendente',
  aprovada: 'ok',
  alerta: 'alerta',
  recusada: 'reprovada',
};

/** A foto mais recente de cada posição (as fotos chegam em ordem de envio). */
export function ultimasPorPosicao(fotos: FotoValidacao[]): FotoValidacao[] {
  const porPosicao = new Map<string, FotoValidacao>();
  for (const f of fotos) porPosicao.set(f.posicao, f);
  return [...porPosicao.values()];
}

/** A IA não vai mais mexer nesta foto (validou ou desistiu). */
const concluida = (f: FotoValidacao) => f.validacaoIa !== 'pendente' || f.motivo != null;

/** Situação agregada, só com a foto mais recente de cada posição. */
export function resumirValidacao(c: ChecklistValidacao): ValidacaoChecklist {
  const ultimas = ultimasPorPosicao(c.fotos);
  const fotosRefazer = ultimas.filter((f) => f.validacaoIa === 'recusada').map((f) => f.posicao);
  const tem = (s: FotoValidacao['validacaoIa']) => ultimas.some((f) => f.validacaoIa === s);
  const situacao: SituacaoApi = fotosRefazer.length
    ? 'reprovada'
    : tem('pendente')
      ? 'pendente'
      : tem('alerta')
        ? 'alerta'
        : 'ok';
  return {
    checklistId: c.id,
    situacao,
    pendenteDeFoto: fotosRefazer.length > 0,
    fotosRefazer,
    fotos: c.fotos.map((f) => ({
      fotoId: f.id,
      posicao: f.posicao,
      situacao: SITUACAO_API[f.validacaoIa],
      motivos:
        f.detalhe?.motivos ??
        (f.motivo && MENSAGENS_SEM_IA[f.motivo]
          ? [{ codigo: f.motivo, mensagem: MENSAGENS_SEM_IA[f.motivo]! }]
          : []),
      kmLido: f.detalhe?.km_lido ?? null,
      placaLida: f.detalhe?.placa_lida ?? null,
      validadoEm: f.validadoEm,
      tentativas: f.tentativas,
    })),
    danosSugeridos: [],
  };
}

@Injectable()
export class ValidacaoFotosService {
  private readonly log = new Logger(ValidacaoFotosService.name);
  private readonly bucket: string | null;

  constructor(
    private readonly repo: ValidacaoFotosRepositorio,
    private readonly visao: ClienteVisao,
    private readonly evidencias: EvidenciasService,
    private readonly aviso: AvisoFoto,
    @Inject(CONFIG) config: Config,
  ) {
    this.bucket = bucketParaVisao(config);
  }

  /** Uma rodada do worker: valida até LOTE fotos e avisa os checklists que ficaram prontos. */
  async processarLote(agora = new Date()): Promise<{ processadas: number }> {
    const fotos = await this.repo.reservar(agora, LOTE);
    for (const foto of fotos) await this.processar(foto, agora);
    for (const checklistId of new Set(fotos.map((f) => f.checklistId))) {
      await this.avisarSePronto(checklistId).catch(() =>
        this.log.warn(`aviso do checklist ${checklistId} falhou`),
      );
    }
    return { processadas: fotos.length };
  }

  private async processar(foto: FotoReservada, agora: Date) {
    try {
      const contexto = await this.repo.contexto(foto);
      if (!contexto) return await this.repo.desistir(foto, 'arquivo_ausente', agora);
      const preparada = await prepararImagem(foto, {
        bucket: this.bucket,
        ler: (chave) => this.evidencias.ler(chave),
      });
      if (preparada.tipo === 'sem_analise') {
        return await this.repo.desistir(foto, preparada.codigo, agora);
      }
      const analise = await this.visao.analisar({ imagem: preparada.imagem });
      const leitura = interpretarAnalise(analise, foto.posicao, { kmReferencia: contexto.km });
      const decisao = decidirValidacao({
        leitura,
        qualidade: analise.qualidade,
        posicao: foto.posicao,
        placaVeiculo: contexto.placa,
        kmInformado: contexto.km,
        kmAnterior: contexto.kmAnterior,
        repetida: contexto.repetida,
      });
      const detalhe: ValidacaoIaDetalhe = {
        motivos: decisao.motivos,
        rotulos: analise.rotulos,
        qualidade: analise.qualidade,
        placa_lida: leitura.placaLida,
        km_lido: leitura.kmLido,
        km_anterior: contexto.kmAnterior,
        sha256: foto.sha256,
        provedor: 'rekognition',
      };
      await this.repo.gravarResultado(
        foto,
        { situacao: decisao.situacao, motivo: decisao.motivos[0]?.mensagem ?? 'ok', detalhe },
        agora,
      );
    } catch (erro) {
      await this.falhou(foto, erro, agora);
    }
  }

  /** Erro do provedor (ou do storage): espera crescente; na última tentativa, desiste. */
  private async falhou(foto: FotoReservada, erro: unknown, agora: Date) {
    this.log.warn(
      `foto ${foto.id}: tentativa ${foto.tentativas} falhou (${(erro as Error).name ?? 'Error'})`,
    );
    try {
      if (foto.tentativas >= MAXIMO_TENTATIVAS) {
        await this.repo.desistir(foto, 'ia_indisponivel', agora);
      } else {
        const espera = ESPERA_BASE_MS * 2 ** foto.tentativas;
        await this.repo.adiar(foto.id, new Date(agora.getTime() + espera));
      }
    } catch {
      // a reserva vence em 5 min e a foto volta para a fila
      this.log.error(`foto ${foto.id}: não deu para registrar a falha`);
    }
  }

  /**
   * Todas as fotos concluídas e alguma posição a refazer: avisa o condutor (C1). O id_evento
   * leva as fotos recusadas: o agente não repete o aviso, e só uma recusa nova gera outro.
   */
  private async avisarSePronto(checklistId: string) {
    const c = await this.repo.checklist(checklistId);
    if (!c || !c.fotos.every(concluida)) return;
    const refazer = ultimasPorPosicao(c.fotos).filter((f) => f.validacaoIa === 'recusada');
    if (!refazer.length) return;
    const telefone = await this.repo.telefonePrincipal(c.condutorId);
    if (!telefone) {
      this.log.warn(`checklist ${c.id}: condutor sem telefone principal, aviso não enviado`);
      return;
    }
    const recusadas = c.fotos.filter((f) => f.validacaoIa === 'recusada').map((f) => f.id);
    await this.aviso.avisar({
      idEvento: idEventoFotoReprovada(c.id, recusadas),
      pessoaId: c.condutorId,
      telefone,
      dados: {
        placa: c.placa ?? '',
        checklist_id: c.id,
        posicoes: refazer.map((f) => f.posicao),
        motivo: refazer[0]!.detalhe?.motivos[0]?.mensagem ?? refazer[0]!.motivo ?? undefined,
      },
    });
  }

  /** GET /checklists/:id/validacao: serviço, `checklists:ler` ou o próprio condutor. */
  async consultar(id: string, usuario: Autenticado): Promise<ValidacaoChecklist> {
    const c = await this.repo.checklist(id);
    if (!c) throw new NotFoundException('Checklist não encontrado.');
    const pode =
      usuario.tipo === 'servico' ||
      can({ scopes: usuario.escopos, roles: usuario.papeis }, 'checklists:ler') ||
      (usuario.condutorId != null && usuario.condutorId === c.condutorId);
    if (!pode) throw new ForbiddenException('Você não pode ver a validação deste checklist.');
    return resumirValidacao(c);
  }
}
