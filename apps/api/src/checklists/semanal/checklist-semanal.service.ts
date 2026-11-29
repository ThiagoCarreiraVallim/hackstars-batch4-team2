// F04/C2: política do checklist semanal (prazo sexta 17h em Cuiabá). Lista da semana por
// veículo, aprovação pelo gestor, bloqueio e liberação do cartão (Prime ou só no banco) e o
// tick de cada minuto (aprovação automática, bloqueio, reparo e lembrete), com avisos C1.
import { can } from '@frota/auth';
import {
  estadoBloqueioCartao,
  motivoBloqueioChecklist,
  situacaoChecklistSemanal,
  type ChecklistSemanaStatus,
  type SituacaoChecklistSemanal,
} from '@frota/domain';
import { MOTIVO_CHECKLIST_PREFIXO } from '@frota/integrations';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { atorId, type Autenticado } from '../../auth/usuario-atual';
import type { Config } from '../../config/config';
import { AuditoriaService } from '../../core/auditoria.service';
import {
  AgenteClient,
  AgenteErro,
  type Notificacao,
  type TipoNotificacao,
} from '../../lib/agente.client';
import { ChecklistsRepositorio, type VeiculoChecklist } from '../checklists.repositorio';
import type {
  AprovacaoResposta,
  AprovarChecklist,
  ChecklistResposta,
  FiltrosSemana,
  Liberacao,
  LinhaSemana,
  RecusaResposta,
  RecusarChecklist,
} from '../checklists.schema';
import { PRIME, type PrimeOpcional } from '../prime';
import {
  ChecklistSemanalRepositorio,
  type FiltroVeiculosSemana,
  type VeiculoSemana,
} from './checklist-semanal.repositorio';
import { gestoresDoVeiculo, interseccao, montarNotificacoes, semRepetir } from './destinatarios';
import { ESCOPO, type PortaEscopo } from './escopo';

export const AGENTE = Symbol('AGENTE');
export type AgenteNotificacoes = Pick<AgenteClient, 'configurado' | 'enviarNotificacoes'>;
export const criarAgente = (c: Config): AgenteNotificacoes =>
  new AgenteClient({ url: c.AGENTE_URL, notificacaoToken: c.AGENTE_NOTIFICACAO_TOKEN });

export const OPCOES_SEMANAL = Symbol('OPCOES_SEMANAL');
export interface OpcoesSemanal {
  /** Prazos anteriores não bloqueiam (CHECKLIST_POLITICA_INICIO). */
  politicaInicio?: Date;
  /** Segundos entre ticks dentro da API; 0 = desligado (CHECKLIST_TICK_INTERVALO_S). */
  tickIntervaloS: number;
}
export const opcoesSemanal = (c: Config): OpcoesSemanal => ({
  politicaInicio: c.CHECKLIST_POLITICA_INICIO,
  tickIntervaloS: c.CHECKLIST_TICK_INTERVALO_S,
});

const DIA_MS = 24 * 3600 * 1000;
/** Janela de entregas lida por veículo (cobre o prazo vencido da semana anterior com folga). */
export const JANELA_ENTREGAS_MS = 21 * DIA_MS;
/** Ordem da lista da semana: o que precisa de ação primeiro. */
export const ORDEM_STATUS: readonly ChecklistSemanaStatus[] = [
  'bloqueado',
  'em_aprovacao',
  'vence_24h',
  'pendente',
  'entregue',
];
const SEM_PERMISSAO = 'Sem permissão para aprovar este checklist.';
const SEM_PERMISSAO_RECUSA = 'Sem permissão para recusar este checklist.';

export interface ResumoTick {
  aprovados: number;
  bloqueados: number;
  liberados: number;
  lembretes: number;
  /** Bloqueios ou liberações que o Prime recusou (o próximo tick tenta de novo). */
  falhas: number;
}

type CartaoVeiculo = Pick<VeiculoChecklist, 'id' | 'placa' | 'cartaoStatus' | 'cartaoMotivo'>;

@Injectable()
export class ChecklistSemanalService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger('ChecklistSemanal');
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly repo: ChecklistSemanalRepositorio,
    private readonly checklists: ChecklistsRepositorio,
    private readonly auditoria: AuditoriaService,
    @Inject(PRIME) private readonly prime: PrimeOpcional,
    @Inject(AGENTE) private readonly agente: AgenteNotificacoes,
    @Inject(OPCOES_SEMANAL) private readonly opcoes: OpcoesSemanal,
    @Inject(ESCOPO) private readonly escopo: PortaEscopo,
  ) {}

  get politicaInicio(): Date | undefined {
    return this.opcoes.politicaInicio;
  }

  onApplicationBootstrap() {
    const s = this.opcoes.tickIntervaloS;
    if (s <= 0) return;
    this.timer = setInterval(() => {
      this.tick().catch((erro: unknown) =>
        this.log.error(`tick do checklist semanal falhou: ${(erro as Error).name}`),
      );
    }, s * 1000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  situacao(v: Pick<VeiculoSemana, 'entreguesEm' | 'pendente'>, agora: Date) {
    return situacaoChecklistSemanal({
      entreguesEm: v.entreguesEm,
      pendente: v.pendente ?? undefined,
      agora,
      politicaInicio: this.opcoes.politicaInicio,
    });
  }

  // --- GET /checklists/semana --------------------------------------------------------------

  async semana(
    usuario: Autenticado,
    filtros: FiltrosSemana,
    agora = new Date(),
  ): Promise<LinhaSemana[]> {
    const escopo = this.escopo.escopoDaSessao(usuario);
    const filtro: FiltroVeiculosSemana = {
      veiculoId: filtros.veiculoId,
      empresaIds: escopo.empresaIds,
      filialIds: interseccao(escopo.filialIds, filtros.filialId ? [filtros.filialId] : undefined),
      departamentoIds: interseccao(
        escopo.departamentoIds,
        filtros.departamento ? [filtros.departamento] : undefined,
      ),
    };
    // condutor (sem checklists:ler): só os veículos em que é usuário
    if (usuario.tipo === 'pessoa' && !podeLer(usuario)) {
      if (!usuario.condutorId) return [];
      filtro.usuarioPessoaId = usuario.condutorId;
    }
    const lista = await this.repo.veiculos(filtro, desde(agora), agora);
    return lista
      .map((v) => this.linha(v, this.situacao(v, agora)))
      .sort(
        (a, b) =>
          ORDEM_STATUS.indexOf(a.status) - ORDEM_STATUS.indexOf(b.status) ||
          a.placa.localeCompare(b.placa),
      );
  }

  private linha(v: VeiculoSemana, s: SituacaoChecklistSemanal): LinhaSemana {
    return {
      veiculoId: v.id,
      placa: v.placa,
      modelo: v.modelo,
      departamento: v.departamento,
      usuarios: v.usuarios,
      status: s.status,
      prazo: s.prazo,
      ultimoChecklistEm: s.ultimoEm ?? null,
      aprovacaoAte: s.aprovacaoAte ?? null,
      checklistId: v.ultimoChecklistId,
      fotosRefazer: v.fotosRefazer,
      recusa: v.recusa,
    };
  }

  // --- POST /checklists/:id/recusar --------------------------------------------------------

  /**
   * A gestão invalida um checklist já enviado (inclusive aprovado): fica no histórico, mas não
   * conta mais. A semana do veículo volta a pendente e, se o prazo já passou, o cartão volta a
   * ser bloqueado. Idempotente: recusar de novo devolve o estado atual (200).
   */
  async recusar(
    id: string,
    corpo: RecusarChecklist,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<RecusaResposta> {
    const ck = await this.checklists.porId(id);
    if (!ck) throw new NotFoundException('Checklist não encontrado.');
    const veiculo = await this.checklists.veiculo(ck.veiculoId);
    if (!veiculo) throw new NotFoundException('Veículo não encontrado.');
    this.autorizarRecusa(usuario, veiculo);
    const ator = atorId(usuario);

    let cartao: RecusaResposta['cartao'] = null;
    const recusou =
      ck.prazoSituacao !== 'recusado' &&
      (await this.checklists.recusar(id, { recusadoPor: ator, motivo: corpo.motivo, agora }));
    const atual = recusou ? null : await this.checklists.porId(id);
    if (recusou) {
      await this.auditoria.registrar({
        atorId: ator,
        acao: 'checklist.recusado',
        entidade: 'checklist',
        entidadeId: id,
        dados: {
          veiculoId: veiculo.id,
          condutorId: ck.condutorId,
          antes: ck.prazoSituacao,
          motivo: corpo.motivo,
        },
      });
    }
    const [v] = await this.repo.veiculos({ veiculoId: veiculo.id }, desde(agora), agora);
    const s = v ? this.situacao(v, agora) : null;
    if (recusou && v && s?.status === 'bloqueado') {
      // mesma regra do tick: prazo vencido sem entrega válida = cartão bloqueado
      const estado = estadoBloqueioCartao({ status: v.cartaoStatus, motivo: v.cartaoMotivo });
      if (estado === 'livre') {
        const motivo = `${MOTIVO_CHECKLIST_PREFIXO} ${motivoBloqueioChecklist(s.prazo)}`;
        const r = await this.alterarCartao('bloquear', v, motivo, ator, agora);
        cartao = r.sucesso ? 'bloqueado' : 'falhou';
      }
    }
    const motivo = atual?.motivoRecusa ?? corpo.motivo;
    await this.avisarRecusa(id, ck.condutorId, veiculo, motivo);
    return {
      id,
      veiculoId: veiculo.id,
      placa: veiculo.placa,
      prazoSituacao: 'recusado',
      recusadoEm: atual?.recusadoEm ?? agora,
      recusadoPor: atual?.recusadoPor ?? ator,
      motivoRecusa: motivo,
      status: s?.status ?? 'pendente',
      cartao,
    };
  }

  /** `gestao_frota` em tudo; `gestor_filial` só no escopo C4; os outros, 403. */
  private autorizarRecusa(usuario: Autenticado, veiculo: VeiculoChecklist): void {
    const gestor =
      usuario.tipo === 'pessoa' &&
      (usuario.papeis.includes('gestao_frota') || usuario.papeis.includes('gestor_filial')) &&
      can({ scopes: usuario.escopos, roles: usuario.papeis }, 'checklists:aprovar');
    if (!gestor) throw new ForbiddenException(SEM_PERMISSAO_RECUSA);
    const soDaFilial = !usuario.papeis.includes('gestao_frota');
    if (soDaFilial && !this.veiculoNoEscopo(usuario, veiculo)) {
      throw new ForbiddenException(SEM_PERMISSAO_RECUSA);
    }
  }

  /** Aviso C1 ao condutor que fez o checklist. Nunca lança: falha não desfaz a recusa. */
  private async avisarRecusa(
    checklistId: string,
    condutorId: string,
    veiculo: Pick<VeiculoChecklist, 'id' | 'placa'>,
    motivo: string,
  ): Promise<void> {
    const tipo: TipoNotificacao = 'checklist_recusado';
    if (!this.agente.configurado) {
      this.log.warn(`aviso ${tipo} pulado: AGENTE_NOTIFICACAO_TOKEN não configurado`);
      return;
    }
    let reservados: Notificacao[] = [];
    try {
      const itens = montarNotificacoes(
        tipo,
        checklistId,
        [{ pessoaId: condutorId, nome: '' }],
        await this.repo.telefones([condutorId]),
        { placa: veiculo.placa, checklist_id: checklistId, motivo },
      );
      const novos = new Set(
        await this.repo.reservarAvisos(
          itens.map((i) => ({ idEvento: i.idEvento, tipo, veiculoId: veiculo.id })),
        ),
      );
      reservados = itens.filter((i) => novos.has(i.idEvento));
      if (reservados.length) await this.agente.enviarNotificacoes(reservados);
    } catch (erro) {
      const status = erro instanceof AgenteErro ? erro.status : (erro as Error).name;
      this.log.error(`aviso ${tipo} falhou (${status}); recusar de novo tenta outra vez`);
      if (reservados.length) {
        await this.repo.desfazerAvisos(reservados.map((i) => i.idEvento)).catch(() => undefined);
      }
    }
  }

  // --- POST /checklists/:id/aprovar --------------------------------------------------------

  async aprovar(
    id: string,
    corpo: AprovarChecklist,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<AprovacaoResposta> {
    const ck = await this.checklists.porId(id);
    if (!ck) throw new NotFoundException('Checklist não encontrado.');
    const veiculo = await this.checklists.veiculo(ck.veiculoId);
    if (!veiculo) throw new NotFoundException('Veículo não encontrado.');
    const aprovadoPor = await this.autorizarAprovacao(corpo, usuario, veiculo);

    if (ck.prazoSituacao !== 'em_aprovacao') return reenvio(ck, aprovadoPor, veiculo);
    const aprovou = await this.checklists.aprovar(id, {
      prazoSituacao: 'aprovado_gestor',
      aprovadoPor,
      agora,
    });
    if (!aprovou) return reenvio((await this.checklists.porId(id)) ?? ck, aprovadoPor, veiculo);

    await this.auditoria.registrar({
      atorId: atorId(usuario),
      acao: 'checklist.aprovado',
      entidade: 'checklist',
      entidadeId: id,
      dados: {
        veiculoId: veiculo.id,
        origem: corpo.origem,
        automatico: false,
        aprovadoPor,
        idMensagem: corpo.idMensagem ?? null,
        observacao: corpo.observacao ?? null,
      },
    });
    const liberacao = await this.liberarSeTravado(
      veiculo,
      'Checklist aprovado pelo gestor.',
      atorId(usuario),
      agora,
    );
    await this.avisarPorId('checklist_liberado', veiculo.id, id, false, agora);
    return {
      id,
      veiculoId: veiculo.id,
      placa: veiculo.placa,
      prazoSituacao: 'aprovado_gestor',
      aprovadoEm: agora,
      aprovadoPor,
      liberacao,
    };
  }

  /** Quem pode aprovar; devolve o `aprovado_por`. */
  private async autorizarAprovacao(
    corpo: AprovarChecklist,
    usuario: Autenticado,
    veiculo: VeiculoChecklist,
  ): Promise<string> {
    if (usuario.tipo === 'servico') {
      if (!corpo.pessoaId) {
        throw new BadRequestException('Informe pessoa_id: o gestor que aprovou pelo agente.');
      }
      const p = await this.repo.pessoa(corpo.pessoaId);
      const pode =
        p?.ativo &&
        (p.papel === 'gestao_frota' ||
          (p.papel === 'gestor_filial' && p.filialId === veiculo.filialId));
      if (!p || !pode) throw new ForbiddenException(SEM_PERMISSAO);
      return `pessoa:${p.id}`;
    }
    if (!can({ scopes: usuario.escopos, roles: usuario.papeis }, 'checklists:aprovar')) {
      throw new ForbiddenException(SEM_PERMISSAO);
    }
    const soDaFilial =
      usuario.papeis.includes('gestor_filial') && !usuario.papeis.includes('gestao_frota');
    if (soDaFilial && !this.veiculoNoEscopo(usuario, veiculo)) {
      throw new ForbiddenException(SEM_PERMISSAO);
    }
    return atorId(usuario);
  }

  private veiculoNoEscopo(usuario: Autenticado, v: VeiculoChecklist): boolean {
    const e = this.escopo.escopoDaSessao(usuario);
    return (
      usuario.filialId === v.filialId &&
      (!e.filialIds || e.filialIds.includes(v.filialId)) &&
      (!e.departamentoIds ||
        (v.departamentoId !== null && e.departamentoIds.includes(v.departamentoId)))
    );
  }

  // --- cartão ------------------------------------------------------------------------------

  /** Bloqueia ou libera no Prime (ou só no banco) e grava o evento e a auditoria. */
  async alterarCartao(
    acao: 'bloquear' | 'liberar',
    v: Pick<VeiculoChecklist, 'id' | 'placa'>,
    motivo: string,
    ator: string,
    agora: Date,
  ): Promise<{ sucesso: boolean; prime: boolean }> {
    let sucesso = true;
    let respostaPrime: unknown = { prime: 'nao_configurado' };
    if (this.prime) {
      try {
        respostaPrime =
          acao === 'bloquear'
            ? await this.prime.bloquearAbastecimento(v.placa, motivo)
            : await this.prime.liberarAbastecimento(v.placa);
      } catch (erro) {
        sucesso = false;
        respostaPrime = { erro: (erro as Error).message };
      }
    }
    await this.checklists.registrarEventoCartao(
      { veiculoId: v.id, acao, motivo, sucesso, respostaPrime, executadoPor: ator },
      agora,
    );
    const acaoAuditoria = {
      bloquear: sucesso ? 'cartao.bloqueado' : 'cartao.bloqueio_falhou',
      liberar: sucesso ? 'cartao.liberado' : 'cartao.liberacao_falhou',
    }[acao];
    await this.auditoria.registrar({
      atorId: ator,
      acao: acaoAuditoria,
      entidade: 'veiculo',
      entidadeId: v.id,
      origem: 'sistema',
      dados: { motivo, prime: Boolean(this.prime) },
    });
    return { sucesso, prime: Boolean(this.prime) };
  }

  /** Solta o cartão travado POR CHECKLIST; bloqueio de outro motivo fica (decisão humana). */
  async liberarSeTravado(
    v: CartaoVeiculo,
    motivo: string,
    ator: string,
    agora: Date,
  ): Promise<Liberacao | null> {
    const estado = estadoBloqueioCartao({ status: v.cartaoStatus, motivo: v.cartaoMotivo });
    if (estado === 'bloqueado_outro_motivo') {
      return {
        cartao: 'mantido',
        motivo: 'Veículo bloqueado por outro motivo; decisão humana.',
        prime: false,
      };
    }
    if (estado === 'livre') return null;
    const r = await this.alterarCartao('liberar', v, motivo, ator, agora);
    return r.sucesso
      ? { cartao: 'liberado', motivo, prime: r.prime }
      : { cartao: 'mantido', motivo: 'Prime não respondeu; tente de novo.', prime: true };
  }

  // --- avisos C1 ---------------------------------------------------------------------------

  /** Aviso de checklist recebido fora do prazo (usuários e gestores do veículo). */
  async avisarEmAprovacao(checklistId: string, veiculoId: string, agora: Date): Promise<number> {
    return this.avisarPorId('checklist_em_aprovacao', veiculoId, checklistId, true, agora);
  }

  private async avisarPorId(
    tipo: TipoNotificacao,
    veiculoId: string,
    chave: string,
    incluirGestores: boolean,
    agora: Date,
  ): Promise<number> {
    try {
      const [v] = await this.repo.veiculos({ veiculoId }, desde(agora), agora);
      return v ? await this.avisar(tipo, v, chave, incluirGestores, agora) : 0;
    } catch (erro) {
      this.log.error(`avisos ${tipo} falharam: ${(erro as Error).name}`);
      return 0;
    }
  }

  /**
   * Manda o aviso a quem ainda não recebeu (`checklist_avisos`). Falha do agente desfaz a
   * reserva para o próximo tick; nunca lança (aviso não desfaz bloqueio nem aprovação).
   */
  private async avisar(
    tipo: TipoNotificacao,
    v: VeiculoSemana,
    chave: string,
    incluirGestores: boolean,
    agora: Date,
  ): Promise<number> {
    if (!this.agente.configurado) {
      this.log.warn(`avisos ${tipo} pulados: AGENTE_NOTIFICACAO_TOKEN não configurado`);
      return 0;
    }
    let reservados: Notificacao[] = [];
    try {
      const gestores = incluirGestores
        ? await gestoresDoVeiculo(
            await this.repo.gestores(v.filialId),
            v,
            this.escopo.departamentosDoGestor,
          )
        : [];
      const pessoas = semRepetir(v.usuarios, gestores);
      if (!pessoas.length) return 0;
      const s = this.situacao(v, agora);
      const dados = {
        placa: v.placa,
        prazo: s.prazo.toISOString(),
        ...(s.aprovacaoAte ? { aprovacao_ate: s.aprovacaoAte.toISOString() } : {}),
      };
      const itens = montarNotificacoes(
        tipo,
        chave,
        pessoas,
        await this.repo.telefones(pessoas.map((p) => p.pessoaId)),
        dados,
      );
      const novos = new Set(
        await this.repo.reservarAvisos(
          itens.map((i) => ({ idEvento: i.idEvento, tipo, veiculoId: v.id })),
        ),
      );
      reservados = itens.filter((i) => novos.has(i.idEvento));
      if (!reservados.length) return 0;
      await this.agente.enviarNotificacoes(reservados);
      return reservados.length;
    } catch (erro) {
      const status = erro instanceof AgenteErro ? erro.status : (erro as Error).name;
      this.log.error(`avisos ${tipo} falharam (${status}); tentam de novo no próximo tick`);
      if (reservados.length) {
        await this.repo.desfazerAvisos(reservados.map((i) => i.idEvento)).catch(() => undefined);
      }
      return 0;
    }
  }

  // --- tick (pnpm checklists:tick) ---------------------------------------------------------

  /** null = outra execução está com a trava (advisory lock). */
  async tick(agora = new Date()): Promise<ResumoTick | null> {
    const r = await this.repo.comTrava(() => this.executarTick(agora));
    if (!r.executou) {
      this.log.warn('tick do checklist semanal já está rodando em outro processo; saindo');
      return null;
    }
    return r.valor;
  }

  private async executarTick(agora: Date): Promise<ResumoTick> {
    const resumo: ResumoTick = {
      aprovados: 0,
      bloqueados: 0,
      liberados: 0,
      lembretes: 0,
      falhas: 0,
    };

    // 1. aprovação automática dos que esperaram 10 min
    const aprovadosPorVeiculo = new Map<string, string>();
    for (const p of await this.repo.pendentesVencidos(agora)) {
      const ok = await this.checklists.aprovar(p.checklistId, {
        prazoSituacao: 'aprovado_automatico',
        aprovadoPor: 'sistema',
        agora,
      });
      if (!ok) continue;
      resumo.aprovados++;
      await this.auditoria.registrar({
        atorId: 'sistema',
        acao: 'checklist.aprovado_automatico',
        entidade: 'checklist',
        entidadeId: p.checklistId,
        origem: 'sistema',
        dados: { veiculoId: p.veiculoId, automatico: true },
      });
      if (!aprovadosPorVeiculo.has(p.veiculoId))
        aprovadosPorVeiculo.set(p.veiculoId, p.checklistId);
    }

    for (const v of await this.repo.veiculos({}, desde(agora), agora)) {
      const s = this.situacao(v, agora);
      const estado = estadoBloqueioCartao({ status: v.cartaoStatus, motivo: v.cartaoMotivo });
      const prazoIso = s.prazo.toISOString();
      const aprovado = aprovadosPorVeiculo.get(v.id);

      if (s.status === 'bloqueado' && estado === 'livre') {
        // 2. bloqueio: prazo vencido sem entrega
        const motivo = `${MOTIVO_CHECKLIST_PREFIXO} ${motivoBloqueioChecklist(s.prazo)}`;
        const r = await this.alterarCartao('bloquear', v, motivo, 'sistema', agora);
        if (!r.sucesso) resumo.falhas++;
        else {
          resumo.bloqueados++;
          await this.avisar('checklist_bloqueio', v, `${v.id}:${prazoIso}`, true, agora);
        }
      } else if (s.status === 'bloqueado' && estado === 'bloqueado_checklist') {
        // aviso de bloqueio que falhou antes (o id_evento impede repetir o que já saiu)
        await this.avisar('checklist_bloqueio', v, `${v.id}:${prazoIso}`, true, agora);
      } else if (
        s.status !== 'bloqueado' &&
        s.status !== 'em_aprovacao' &&
        estado === 'bloqueado_checklist'
      ) {
        // 3. reparo (e liberação dos aprovados agora): em dia com cartão travado por checklist
        const motivo = aprovado ? 'Checklist aprovado automaticamente.' : 'Checklist em dia.';
        const r = await this.alterarCartao('liberar', v, motivo, 'sistema', agora);
        if (!r.sucesso) resumo.falhas++;
        else resumo.liberados++;
        if (r.sucesso && aprovado)
          await this.avisar('checklist_liberado', v, aprovado, false, agora);
      } else if (aprovado) {
        await this.avisar('checklist_liberado', v, aprovado, false, agora);
      }

      // 4. lembrete: vence em menos de 24 h (só os usuários)
      if (s.status === 'vence_24h') {
        resumo.lembretes += await this.avisar(
          'checklist_lembrete',
          v,
          `${v.id}:${prazoIso}`,
          false,
          agora,
        );
      }
    }

    await this.auditoria
      .registrar({
        atorId: 'sistema',
        acao: 'checklist.tick',
        entidade: 'checklist',
        entidadeId: null,
        origem: 'sistema',
        dados: resumo,
      })
      .catch((erro: unknown) =>
        this.log.error(`audit_log falhou para checklist.tick: ${(erro as Error).name}`),
      );
    return resumo;
  }
}

const desde = (agora: Date) => new Date(agora.getTime() - JANELA_ENTREGAS_MS);

function podeLer(usuario: Autenticado): boolean {
  return can({ scopes: usuario.escopos, roles: usuario.papeis }, 'checklists:ler');
}

/** Já aprovado pelo mesmo gestor = 200 com o estado atual; senão, 409. */
function reenvio(
  ck: ChecklistResposta,
  aprovadoPor: string,
  veiculo: Pick<VeiculoChecklist, 'id' | 'placa'>,
): AprovacaoResposta {
  if (ck.prazoSituacao === 'aprovado_gestor' && ck.aprovadoPor === aprovadoPor) {
    return {
      id: ck.id,
      veiculoId: veiculo.id,
      placa: veiculo.placa,
      prazoSituacao: ck.prazoSituacao,
      aprovadoEm: ck.aprovadoEm,
      aprovadoPor: ck.aprovadoPor,
      liberacao: null,
    };
  }
  throw new ConflictException('Checklist não está em aprovação.');
}
