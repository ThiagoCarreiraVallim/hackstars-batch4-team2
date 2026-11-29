import { randomUUID } from 'node:crypto';
import { decidirRecebimento } from '@frota/domain';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { EvidenciaGravada } from '../armazenamento/evidencias.schema';
import { EvidenciasService } from '../armazenamento/evidencias.service';
import { ChamadosService } from '../chamados/chamados.service';
import { desembrulhar, repetido, type Repetido } from '../comum/idempotencia.interceptor';
import { AuditoriaService } from '../core/auditoria.service';
import { chamadosDasRespostas, fotoDoChamado } from './checklist-chamados';
import { ChecklistModelosRepositorio } from './checklist-modelos.repositorio';
import {
  ChecklistsRepositorio,
  type FotoNova,
  type ModeloChecklist,
} from './checklists.repositorio';
import type {
  ChamadoAberto,
  ChecklistResposta,
  CriarChecklist,
  EnviarFoto,
  FiltrosChecklists,
  FotoChecklist,
  FotoResposta,
  Liberacao,
  RevisarChecklist,
} from './checklists.schema';
import { PreValidacaoService } from './ia/pre-validacao.service';
import { ChecklistSemanalService, JANELA_ENTREGAS_MS } from './semanal/checklist-semanal.service';

export interface ArquivoEnviado {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

/** Posição da i-ésima foto: a informada ou a i-ésima exigida pelo modelo (extra_N depois). */
export function posicaoDaFoto(
  foto: { posicao?: string },
  i: number,
  modelo: ModeloChecklist | null,
) {
  const posicao = foto.posicao ?? modelo?.fotosExigidas[i]?.posicao ?? `extra_${i + 1}`;
  const exigida = modelo?.fotosExigidas.find((f) => f.posicao === posicao);
  return { posicao, fotoExigidaId: exigida?.id ?? null };
}

@Injectable()
export class ChecklistsService {
  private readonly log = new Logger(ChecklistsService.name);

  constructor(
    private readonly repo: ChecklistsRepositorio,
    private readonly evidencias: EvidenciasService,
    private readonly auditoria: AuditoriaService,
    private readonly semanal: ChecklistSemanalService,
    @Optional() private readonly chamados?: ChamadosService,
    @Optional() private readonly modelos?: ChecklistModelosRepositorio,
    @Optional() private readonly preValidacao?: PreValidacaoService,
  ) {}

  listar(filtros: FiltrosChecklists): Promise<ChecklistResposta[]> {
    return this.repo.listar(filtros);
  }

  async detalhe(id: string): Promise<ChecklistResposta> {
    const c = await this.repo.porId(id);
    if (!c) throw new NotFoundException('Checklist não encontrado.');
    return c;
  }

  async ultimo(veiculoId: string): Promise<ChecklistResposta> {
    const c = await this.repo.ultimoDoVeiculo(veiculoId);
    if (!c) throw new NotFoundException('Nenhum checklist deste veículo.');
    return c;
  }

  /**
   * Registra o checklist e guarda as fotos (SHA-256 conferido). F04/C2: no prazo, libera o
   * cartão travado por checklist na hora; com o veículo já bloqueado, entra `em_aprovacao`
   * (aprovação automática em 10 min) sem liberar. A revisão R10 e a validação por IA das
   * fotos ficam `pendente`. O prazo usa a hora do servidor, nunca o `realizadoEm` do PWA.
   * Conta para o VEÍCULO: qualquer pessoa que o usa pode entregar.
   */
  async registrar(
    { fotos, km, modeloId, realizadoEm, preValidacoesReprovadas, ...dados }: CriarChecklist,
    ator: string,
    agora = new Date(),
  ): Promise<ChecklistResposta | Repetido<ChecklistResposta>> {
    if (dados.idMensagem) {
      const existente = await this.repo.porIdMensagem(dados.idMensagem);
      if (existente) return repetido(existente);
    }
    const veiculo = await this.repo.veiculo(dados.veiculoId);
    if (!veiculo) throw new NotFoundException('Veículo não encontrado.');
    const modelo = await this.repo.modelo(modeloId);
    if (modeloId && !modelo) throw new NotFoundException('Modelo de checklist não encontrado.');

    const historico = await this.repo.historicoSemanal(
      veiculo.id,
      new Date(agora.getTime() - JANELA_ENTREGAS_MS),
    );
    const decisao = decidirRecebimento({
      entreguesEm: historico.entreguesEm,
      pendente: historico.pendente,
      agora,
      politicaInicio: this.semanal.politicaInicio,
    });
    const aprovacaoAte = decisao.prazoSituacao === 'em_aprovacao' ? decisao.aprovacaoAte : null;

    const id = randomUUID();
    const gravadas: FotoNova[] = [];
    for (const [i, foto] of fotos.entries())
      gravadas.push(await this.gravarFoto(id, foto, i, modelo, agora));

    const checklist = await this.repo.criar(
      {
        ...dados,
        id,
        km: km ?? veiculo.kmAtual,
        kmInformado: km != null,
        modelo,
        realizadoEm: realizadoEm ?? agora,
        fotos: gravadas,
        prazoSituacao: decisao.prazoSituacao,
        aprovacaoAte,
      },
      agora,
    );
    const preValidadas = await this.aplicarTokens(
      checklist,
      gravadas.map((g, i) => ({ ...g, validacaoToken: fotos[i]?.validacaoToken })),
      agora,
    );
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'checklist.registrado',
      entidade: 'checklist',
      entidadeId: id,
      dados: {
        veiculoId: veiculo.id,
        km: checklist.km,
        fotos: gravadas.map((f) => ({ posicao: f.posicao, sha256: f.sha256 })),
        itensNok: checklist.itensNok.length,
        revisao: 'pendente',
        prazoSituacao: decisao.prazoSituacao,
        atendimentoId: checklist.atendimentoId,
        ...(preValidacoesReprovadas != null && { preValidacoesReprovadas }),
        ...(preValidadas > 0 && { fotosPreValidadas: preValidadas }),
      },
    });
    const chamadosAbertos = await this.abrirChamadosDasRespostas(
      checklist,
      modelo,
      ator,
      dados.respostas,
      fotos,
    );
    if (decisao.prazoSituacao === 'no_prazo') {
      const liberacao = await this.semanal.liberarSeTravado(
        veiculo,
        'Checklist em dia.',
        ator,
        agora,
      );
      return { ...checklist, liberacao, chamadosAbertos };
    }
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'checklist.em_aprovacao',
      entidade: 'checklist',
      entidadeId: id,
      dados: { veiculoId: veiculo.id, aprovacaoAte: decisao.aprovacaoAte.toISOString() },
    });
    await this.semanal.avisarEmAprovacao(id, veiculo.id, agora);
    const liberacao: Liberacao = { cartao: 'mantido', motivo: decisao.motivo, prime: false };
    return { ...checklist, liberacao, chamadosAbertos };
  }

  private async gravarFoto(
    checklistId: string,
    foto: FotoChecklist,
    i: number,
    modelo: ModeloChecklist | null,
    agora: Date,
  ): Promise<FotoNova> {
    const gravada = await this.evidencias.gravarBase64('checklists', checklistId, foto);
    return {
      ...gravada,
      ...posicaoDaFoto(foto, i, modelo),
      capturadaEm: foto.capturadaEm ?? agora,
      latitude: foto.latitude ?? null,
      longitude: foto.longitude ?? null,
    };
  }

  /** Upload multipart de uma foto (PWA/web). Mesmo arquivo de novo = mesma foto (200). */
  async enviarFoto(
    checklistId: string,
    arquivo: ArquivoEnviado | undefined,
    campos: EnviarFoto,
    ator: string,
    agora = new Date(),
  ): Promise<FotoResposta> {
    const checklist = await this.detalhe(checklistId);
    if (!arquivo) throw new BadRequestException('Envie o arquivo no campo "arquivo".');
    const gravada = await this.evidencias.gravar(
      'checklists',
      checklistId,
      arquivo.buffer,
      arquivo.mimetype,
      campos.sha256,
    );
    const modelo = checklist.modeloId ? await this.repo.modelo(checklist.modeloId) : null;
    const foto = await this.repo.adicionarFoto(checklistId, {
      ...gravada,
      ...posicaoDaFoto({ posicao: campos.posicao }, 0, modelo),
      capturadaEm: campos.capturadaEm ?? agora,
      latitude: campos.latitude ?? null,
      longitude: campos.longitude ?? null,
    });
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'checklist.foto_enviada',
      entidade: 'checklist',
      entidadeId: checklistId,
      dados: { fotoId: foto.id, posicao: foto.posicao, sha256: foto.sha256 },
    });
    await this.aplicarTokens(
      { id: checklistId, fotos: [foto] },
      [{ ...gravada, posicao: foto.posicao, validacaoToken: campos.validacaoToken }],
      agora,
    );
    return foto;
  }

  /**
   * #86: fotos com token da pré-validação ganham a validação na hora (sem Rekognition). Sem
   * token, ou com token inválido, ficam `pendente` para o worker. Nunca derruba o envio.
   */
  private async aplicarTokens(
    checklist: Pick<ChecklistResposta, 'id' | 'fotos'>,
    gravadas: (EvidenciaGravada & { posicao: string; validacaoToken?: string | null })[],
    agora: Date,
  ): Promise<number> {
    if (!this.preValidacao || !gravadas.some((g) => g.validacaoToken)) return 0;
    const fotos = gravadas.flatMap((g) => {
      const salva = checklist.fotos.find((f) => f.sha256 === g.sha256 && f.posicao === g.posicao);
      return salva
        ? [
            {
              id: salva.id,
              checklistId: checklist.id,
              posicao: g.posicao,
              chave: g.chave,
              sha256: g.sha256,
              mimetype: g.mimetype,
              tamanhoBytes: g.tamanhoBytes,
              validacaoToken: g.validacaoToken,
            },
          ]
        : [];
    });
    try {
      return await this.preValidacao.aplicarTokens(fotos, agora);
    } catch (erro) {
      this.log.warn(`checklist ${checklist.id}: tokens não aplicados (${(erro as Error).name})`);
      return 0;
    }
  }

  async arquivoDaFoto(fotoId: string) {
    const foto = await this.repo.foto(fotoId);
    const conteudo = foto ? await this.evidencias.ler(foto.chave) : null;
    if (!foto || !conteudo) throw new NotFoundException('Foto não encontrada.');
    return { conteudo, mimetype: foto.mimetype };
  }

  /** R10: a gestão aprova ou recusa e pode apontar danos. */
  async revisar(id: string, revisao: RevisarChecklist, ator: string, agora = new Date()) {
    const antes = await this.detalhe(id);
    if (antes.prazoSituacao === 'recusado') {
      throw new ConflictException('Checklist recusado pela gestão: o condutor precisa refazer.');
    }
    const depois = await this.repo.revisar(id, revisao, ator, agora);
    if (!depois) throw new NotFoundException('Checklist não encontrado.');
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'checklist.revisado',
      entidade: 'checklist',
      entidadeId: id,
      dados: { antes: antes.revisao, depois: revisao.situacao, danos: revisao.danos.length },
    });
    for (const dano of depois.danos.filter((d) => !antes.danos.some((a) => a.id === d.id))) {
      await this.auditoria.registrar({
        atorId: ator,
        acao: 'dano.apontado',
        entidade: 'dano',
        entidadeId: dano.id,
        dados: { checklistId: id, veiculoId: depois.veiculoId, posicao: dano.posicao },
      });
    }
    return depois;
  }

  /**
   * Respostas Sim/Não com problema abrem chamado (regra `abrir_chamado` do modelo), com a foto
   * da posição mais relevante. Falha ao abrir não desfaz o checklist: fica no log e na auditoria.
   */
  private async abrirChamadosDasRespostas(
    checklist: ChecklistResposta,
    modelo: ModeloChecklist | null,
    ator: string,
    respostas: CriarChecklist['respostas'],
    fotos: FotoChecklist[],
  ): Promise<ChamadoAberto[]> {
    if (!this.chamados || !this.modelos || !respostas.length) return [];
    const completo = await this.modelos.vigente(checklist.modeloId ?? undefined);
    if (!completo) return [];
    const comPosicao = fotos.map((f, i) => ({
      ...f,
      posicao: posicaoDaFoto(f, i, modelo).posicao,
    }));
    const abertos: ChamadoAberto[] = [];
    for (const { categoria, descricao } of chamadosDasRespostas(completo, respostas)) {
      const foto = fotoDoChamado(categoria, comPosicao);
      try {
        const chamado = desembrulhar(
          await this.chamados.abrir(
            {
              veiculoId: checklist.veiculoId,
              abertoPor: checklist.condutorId,
              categoria,
              prioridade: 'media',
              descricao,
              foto: foto
                ? { base64: foto.base64, mimetype: foto.mimetype, sha256: foto.sha256 }
                : null,
              evidencias: [],
              origem: 'web',
            },
            ator,
          ),
        );
        abertos.push({ id: chamado.id, categoria, protocolo: chamado.protocolo });
      } catch (erro) {
        this.log.warn(
          `Chamado de ${categoria} do checklist ${checklist.id} falhou: ${(erro as Error).message}`,
        );
        await this.auditoria.registrar({
          atorId: ator,
          acao: 'checklist.chamado_falhou',
          entidade: 'checklist',
          entidadeId: checklist.id,
          dados: { categoria },
        });
      }
    }
    return abertos;
  }
}
