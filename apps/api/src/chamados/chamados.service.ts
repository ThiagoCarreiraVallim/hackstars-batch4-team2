import { randomUUID } from 'node:crypto';
import { can, dentroDoEscopo, restringir } from '@frota/auth';
import {
  categoriaPorNome,
  podeMover,
  prazoDoChamado,
  statusDaEtapa,
  type EtapaChamado,
} from '@frota/domain';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { decodificarBase64, EvidenciasService } from '../armazenamento/evidencias.service';
import { escopoDaSessao } from '../auth/escopo';
import type { Autenticado } from '../auth/usuario-atual';
import { atorId } from '../auth/usuario-atual';
import { repetido, type Repetido } from '../comum/idempotencia.interceptor';
import { erroPostgres } from '../comum/pg-erros.filter';
import { AuditoriaService } from '../core/auditoria.service';
import { AgenteErro, type AgenteClient } from '../lib/agente.client';
import {
  ChamadosRepositorio,
  type EvidenciaNova,
  type MudancaChamado,
} from './chamados.repositorio';
import {
  MAXIMO_EVIDENCIAS_CHAMADO,
  type AtualizarChamado,
  type CategoriaResposta,
  type ChamadoResposta,
  type CriarChamado,
  type EvidenciaChamadoEnviada,
  type FiltrosChamados,
} from './chamados.schema';

/** Pelo WhatsApp a foto do problema é obrigatória; os outros canais seguem a regra da categoria. */
export const MSG_CHAMADO_WHATSAPP_SEM_FOTO =
  'Chamado aberto pelo WhatsApp precisa de pelo menos uma foto do problema (campo foto).';
export const MSG_ESCOLHA_RESPONSAVEL = 'Escolha o responsável antes de tratar.';
export const msgEvidenciaObrigatoria = (categoria: string) =>
  `Para ${categoria}, anexe ao menos uma foto, vídeo ou documento.`;
export const msgTransicaoInvalida = (de: EtapaChamado, para: EtapaChamado) =>
  `O chamado está ${ROTULO_ETAPA[de]} e não pode ir para ${ROTULO_ETAPA[para]}.`;

const ROTULO_ETAPA: Record<EtapaChamado, string> = {
  novo: 'novo',
  em_tratamento: 'em tratamento',
  resolvido: 'resolvido',
  cancelado: 'cancelado',
};
const ROTULO_CANAL: Record<string, string> = {
  whatsapp: 'WhatsApp',
  formulario: 'App',
  web: 'Web',
};
const TENTATIVAS_PROTOCOLO = 3;

const protocoloDuplicado = (erro: unknown) => {
  const pg = erroPostgres(erro);
  return pg?.code === '23505' && /protocolo/i.test(pg.constraint_name ?? '');
};

/** C1 pelo agente de WhatsApp (o módulo injeta um `AgenteClient` com timeout de 10 s). */
export const AGENTE_CHAMADOS = Symbol('AGENTE_CHAMADOS');
export type AgenteAvisos = Pick<AgenteClient, 'configurado' | 'enviarNotificacoes'>;

const nomeDoAtor = (u: Autenticado) => (u.tipo === 'pessoa' ? u.nome : null);
const podeGerir = (u: Autenticado) => can({ scopes: u.escopos, roles: u.papeis }, 'chamados:gerir');
const ehAutor = (u: Autenticado, c: Pick<ChamadoResposta, 'abertoPor'>) =>
  u.condutorId !== null && u.condutorId === c.abertoPor;

/**
 * C4: gestor de filial vê os chamados da filial e dos setores dele (área do veículo ou, sem
 * veículo, de quem abriu); quem abriu sempre vê o próprio chamado.
 */
export function chamadoVisivel(c: ChamadoResposta, usuario: Autenticado): boolean {
  return ehAutor(usuario, c) || dentroDoEscopo(c, escopoDaSessao(usuario));
}

@Injectable()
export class ChamadosService {
  private readonly log = new Logger('Chamados');

  constructor(
    private readonly repo: ChamadosRepositorio,
    private readonly evidencias: EvidenciasService,
    private readonly auditoria: AuditoriaService,
    @Inject(AGENTE_CHAMADOS) private readonly agente: AgenteAvisos,
  ) {}

  categorias(): Promise<CategoriaResposta[]> {
    return this.repo.categorias();
  }

  /** Filtro de filial/setor fora da área da sessão devolve só os chamados que ela abriu. */
  listar(
    filtros: FiltrosChamados,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<ChamadoResposta[]> {
    const area = restringir(filtros, escopoDaSessao(usuario));
    return this.repo.listar(filtros, { area, autorId: usuario.condutorId }, agora);
  }

  /** Fora da área da sessão = 404 (não revela que existe). */
  async detalhe(id: string, usuario: Autenticado, agora = new Date()): Promise<ChamadoResposta> {
    const chamado = await this.repo.porId(id, agora);
    if (!chamado || !chamadoVisivel(chamado, usuario)) {
      throw new NotFoundException('Chamado não encontrado.');
    }
    return chamado;
  }

  async abrir(
    { foto, evidencias, ...dados }: CriarChamado,
    /** Quem abriu; `string` = só o `atorId` (ex.: chamado aberto pelo checklist). */
    usuario: Autenticado | string,
    agora = new Date(),
  ): Promise<ChamadoResposta | Repetido<ChamadoResposta>> {
    const arquivos: EvidenciaChamadoEnviada[] = [
      ...(foto ? [{ ...foto, tipo: 'foto' as const, nome: 'foto' }] : []),
      ...evidencias,
    ];
    if (arquivos.length > MAXIMO_EVIDENCIAS_CHAMADO) {
      throw new BadRequestException(`Envie no máximo ${MAXIMO_EVIDENCIAS_CHAMADO} evidências.`);
    }
    if (dados.origem === 'whatsapp' && !arquivos.some((a) => a.tipo === 'foto')) {
      throw new BadRequestException(MSG_CHAMADO_WHATSAPP_SEM_FOTO);
    }
    const categoria = categoriaPorNome(dados.categoria, await this.repo.categorias());
    if (categoria?.evidenciaObrigatoria && dados.origem !== 'whatsapp' && arquivos.length === 0) {
      throw new BadRequestException(msgEvidenciaObrigatoria(categoria.nome));
    }
    if (dados.idMensagem) {
      const existente = await this.repo.porIdMensagem(dados.idMensagem, agora);
      if (existente) return repetido(existente);
    }

    const id = randomUUID();
    const gravadas: EvidenciaNova[] = [];
    for (const a of arquivos) {
      // Mesmo caminho de gravarBase64 (confere o SHA-256, R5), aceitando também vídeo.
      const g = await this.evidencias.gravar(
        'chamados',
        id,
        decodificarBase64(a.base64),
        a.mimetype,
        a.sha256,
      );
      gravadas.push({ ...g, tipo: a.tipo, nome: a.nome });
    }

    const ator = typeof usuario === 'string' ? usuario : atorId(usuario);
    const canal = ROTULO_CANAL[dados.origem] ?? dados.origem;
    const n = gravadas.length;
    for (let tentativa = 1; ; tentativa++) {
      try {
        const chamado = await this.repo.criar(
          {
            id,
            veiculoId: dados.veiculoId ?? null,
            abertoPor: dados.abertoPor,
            canal: dados.origem,
            categoria: dados.categoria,
            categoriaId: categoria?.id ?? null,
            prioridade: categoria?.prioridade ?? dados.prioridade,
            slaHoras: categoria ? categoria.prazoDias * 24 : 24,
            prazoEm: categoria ? prazoDoChamado(agora, categoria.prazoDias) : null,
            descricao: dados.descricao,
            idMensagem: dados.idMensagem ?? null,
            atendimentoId: dados.atendimentoId ?? null,
            evidencias: gravadas,
            enviadoPor: ator,
            abertura: {
              atorId: ator,
              atorNome: typeof usuario === 'string' ? null : nomeDoAtor(usuario),
              deStatus: null,
              paraStatus: 'aberto',
              responsavel: null,
              texto: `Aberto por ${canal} com ${n} ${n === 1 ? 'evidência' : 'evidências'}`,
            },
          },
          agora,
        );
        await this.auditoria.registrar({
          atorId: ator,
          acao: 'chamado.aberto',
          entidade: 'chamado',
          entidadeId: chamado.id,
          dados: {
            protocolo: chamado.protocolo,
            veiculoId: chamado.veiculoId,
            categoria: chamado.categoria,
            categoriaId: chamado.categoriaId,
            prioridade: chamado.prioridade,
            canal: chamado.canal,
            atendimentoId: chamado.atendimentoId,
            fotoSha256: chamado.fotoSha256,
            sha256: gravadas.map((g) => g.sha256),
          },
        });
        return chamado;
      } catch (erro) {
        if (!protocoloDuplicado(erro)) throw erro;
        if (tentativa >= TENTATIVAS_PROTOCOLO) {
          throw new ConflictException('Não foi possível gerar o protocolo; tente de novo.');
        }
      }
    }
  }

  /** C5: trata, resolve, reabre ou troca o responsável. Avisa o autor (C1) se a etapa mudou. */
  async atualizar(
    id: string,
    dados: AtualizarChamado,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<ChamadoResposta> {
    const antes = await this.detalhe(id, usuario, agora);
    const de = antes.etapa;
    const para = dados.status && dados.status !== de ? dados.status : undefined;
    const responsavel = dados.responsavel ?? antes.responsavel;
    const mudanca: MudancaChamado = {};
    const textos: string[] = [];

    if (para) {
      if (!podeMover(de, para)) throw new ConflictException(msgTransicaoInvalida(de, para));
      if (de === 'novo' && para === 'em_tratamento' && !responsavel) {
        throw new UnprocessableEntityException(MSG_ESCOLHA_RESPONSAVEL);
      }
      mudanca.status = statusDaEtapa(para);
      if (para === 'em_tratamento') {
        mudanca.emTratamentoEm = agora;
        if (de === 'resolvido') mudanca.resolvidoEm = null;
        textos.push(
          `${de === 'resolvido' ? 'Reaberto. ' : ''}Em tratamento: ${responsavel ?? 'a definir'}`,
        );
      } else {
        mudanca.resolvidoEm = agora;
        textos.push('Resolvido');
      }
    }
    if (dados.responsavel && dados.responsavel !== antes.responsavel) {
      mudanca.responsavel = dados.responsavel;
      if (para !== 'em_tratamento') textos.push(`Responsável: ${dados.responsavel}`);
    }
    if (dados.observacao) textos.push(dados.observacao);
    if (textos.length === 0) return antes;

    const ator = atorId(usuario);
    const { chamado, historicoId } = await this.repo.atualizar(
      id,
      mudanca,
      {
        atorId: ator,
        atorNome: nomeDoAtor(usuario),
        deStatus: para ? antes.status : null,
        paraStatus: mudanca.status ?? null,
        responsavel: mudanca.responsavel ?? (para ? responsavel : null),
        texto: textos.join('. '),
      },
      agora,
    );
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'chamado.atualizado',
      entidade: 'chamado',
      entidadeId: id,
      dados: {
        protocolo: chamado.protocolo,
        de,
        para: para ?? de,
        responsavel: chamado.responsavel,
        observacao: Boolean(dados.observacao),
      },
    });
    if (para) await this.avisarAutor(chamado, historicoId);
    return chamado;
  }

  /** C1 `chamado_atualizado`. Falha do agente não desfaz o PATCH; o log só leva ids e HTTP. */
  private async avisarAutor(chamado: ChamadoResposta, historicoId: string): Promise<void> {
    if (!this.agente.configurado) {
      this.log.log(`avisos desligados: chamado_id=${chamado.id}`);
      return;
    }
    try {
      const contato = await this.repo.contatoDoAutor(chamado.abertoPor);
      if (!contato) return;
      await this.agente.enviarNotificacoes([
        {
          idEvento: `chamado:${chamado.id}:${historicoId}`,
          tipo: 'chamado_atualizado',
          pessoaId: contato.pessoaId,
          telefone: contato.telefone,
          dados: {
            protocolo: chamado.protocolo,
            status: chamado.etapa,
            ...(chamado.responsavel ? { responsavel: chamado.responsavel } : {}),
          },
        },
      ]);
    } catch (erro) {
      const http = erro instanceof AgenteErro ? erro.status : 500;
      this.log.warn(`aviso chamado_atualizado falhou: chamado_id=${chamado.id} http=${http}`);
    }
  }

  /** Arquivo da evidência: quem gere chamados ou o próprio autor. */
  async arquivoDaEvidencia(
    id: string,
    evidenciaId: string,
    usuario: Autenticado,
  ): Promise<{ conteudo: Buffer; mimetype: string; nome: string }> {
    const chamado = await this.detalhe(id, usuario);
    if (!podeGerir(usuario) && !ehAutor(usuario, chamado)) {
      throw new ForbiddenException('Seu perfil não pode ver as evidências deste chamado.');
    }
    const evidencia = await this.repo.evidencia(id, evidenciaId);
    const conteudo = evidencia ? await this.evidencias.ler(evidencia.chave) : null;
    if (!evidencia || !conteudo) throw new NotFoundException('Evidência não encontrada.');
    return { conteudo, mimetype: evidencia.mimetype, nome: evidencia.nome };
  }
}
