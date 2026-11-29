import { can, dentroDoEscopo, restringir } from '@frota/auth';
import { situacaoVencimento } from '@frota/domain';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { escopoDaSessao, type Escopo } from '../auth/escopo';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { repetido, type Repetido } from '../comum/idempotencia.interceptor';
import { AuditoriaService } from '../core/auditoria.service';
import { UtilizacoesRepositorio, type CondutorPassagem } from './utilizacoes.repositorio';
import type {
  CriarUtilizacao,
  FiltrosPosses,
  FiltrosUtilizacoes,
  Passagem,
  PassagemResposta,
  PosseListada,
  UtilizacaoRegistrada,
  UtilizacaoResposta,
} from './utilizacoes.schema';

/** Quem chamou: a sessão (checa área e permissão) ou só o `atorId` (chamada interna). */
type Quem = Autenticado | string;

const gereFrota = (u: Autenticado) =>
  can({ scopes: u.escopos, roles: u.papeis }, 'veiculos:editar');
/** Gestor de filial e gestão de frota atendem chamados e podem passar veículos da área. */
const atendeChamados = (u: Autenticado) =>
  can({ scopes: u.escopos, roles: u.papeis }, 'chamados:gerir');

/**
 * Pode receber o veículo numa passagem? Cadastro ativo, sem bloqueio e CNH não vencida
 * (sem validade informada passa: o alerta de CNH cobra o cadastro).
 */
export function motivoNaoPodeReceber(c: CondutorPassagem, agora: Date): string | null {
  if (!c.ativo) return 'O cadastro de quem recebe está inativo.';
  if (c.cadastroBloqueado) return 'O cadastro de quem recebe está bloqueado.';
  if (situacaoVencimento(c.cnhValidade, agora, 0).situacao === 'vencido') {
    return 'A CNH de quem recebe está vencida.';
  }
  return null;
}

@Injectable()
export class UtilizacoesService {
  constructor(
    private readonly repo: UtilizacoesRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  listar(filtros: FiltrosUtilizacoes): Promise<UtilizacaoResposta[]> {
    return this.repo.listar(filtros);
  }

  /** C4: só as posses dos veículos da área da sessão. */
  async posses(filtros: FiltrosPosses, escopo: Escopo = {}): Promise<PosseListada[]> {
    const area = restringir({}, escopo);
    if (area.vazio) return [];
    return this.repo.posses(filtros, area);
  }

  /** Veículo fora da área da sessão (C4) = 404, sem revelar que existe. */
  private async exigirVeiculo(veiculoId: string, escopo: Escopo) {
    const v = await this.repo.veiculoArea(veiculoId);
    if (!v || !dentroDoEscopo(v, escopo)) throw new NotFoundException('Veículo não encontrado.');
    return v;
  }

  /** "Peguei" / "devolvi". Na saída, itinerário e finalidade são obrigatórios. */
  async registrar(
    dados: CriarUtilizacao,
    quem: Quem,
    agora = new Date(),
  ): Promise<UtilizacaoRegistrada | Repetido<UtilizacaoRegistrada>> {
    if (typeof quem !== 'string' && quem.tipo === 'pessoa') {
      await this.exigirVeiculo(dados.veiculoId, escopoDaSessao(quem));
      // condutor registra só o próprio uso; em nome de outro, só a gestão de frota
      if (dados.condutorId !== quem.condutorId && !gereFrota(quem)) {
        throw new ForbiddenException('Registre só o seu próprio uso do veículo.');
      }
    }
    if (dados.idMensagem) {
      const existente = await this.repo.porIdMensagem(dados.idMensagem);
      if (existente) {
        return repetido({ ...existente, posse: await this.repo.posseAberta(existente.veiculoId) });
      }
    }
    if (dados.tipo === 'saida' && !(dados.itinerario && dados.finalidade)) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Na saída, informe itinerário e finalidade.',
        erros: [
          ...(dados.itinerario ? [] : [{ campo: 'itinerario', mensagem: 'Obrigatório na saída' }]),
          ...(dados.finalidade ? [] : [{ campo: 'finalidade', mensagem: 'Obrigatório na saída' }]),
        ],
      });
    }
    const { utilizacao, posse, decisao } = await this.repo.registrar(dados, agora);
    await this.auditoria.registrar({
      atorId: typeof quem === 'string' ? quem : atorId(quem),
      acao: `utilizacao.${utilizacao.tipo}`,
      entidade: 'utilizacao',
      entidadeId: utilizacao.id,
      dados: {
        veiculoId: utilizacao.veiculoId,
        condutorId: utilizacao.condutorId,
        km: utilizacao.km,
        combustivel: utilizacao.combustivel,
        saidaId: utilizacao.saidaId,
        posse: { acao: decisao.acao, motivo: decisao.motivo, posseId: posse?.id ?? null },
        atendimentoId: utilizacao.atendimentoId,
      },
    });
    return { ...utilizacao, posse };
  }

  /**
   * Passa o veículo a outro condutor: encerra a posse atual e abre a do próximo. Quem recebe
   * precisa poder dirigir (cadastro ativo e CNH não vencida). Pela sessão: veículo e quem
   * recebe na área dela (C4), e `fixo` só com `veiculos:editar`.
   */
  async passar(dados: Passagem, quem: Quem, agora = new Date()): Promise<PassagemResposta> {
    const sessao = typeof quem === 'string' ? null : quem;
    const escopo = sessao ? escopoDaSessao(sessao) : {};
    if (sessao) {
      await this.exigirVeiculo(dados.veiculoId, escopo);
      if (dados.fixo && sessao.tipo === 'pessoa' && !gereFrota(sessao)) {
        throw new ForbiddenException('Só a gestão de frota troca o condutor fixo.');
      }
      // condutor (sem papel de gestão) só passa o veículo que está com ele
      if (sessao.tipo === 'pessoa' && !gereFrota(sessao) && !atendeChamados(sessao)) {
        const aberta = await this.repo.posseAberta(dados.veiculoId);
        if (!aberta || aberta.condutorId !== sessao.condutorId) {
          throw new ForbiddenException('Só quem está com o veículo pode passá-lo.');
        }
      }
    }
    const recebe = await this.repo.condutorPassagem(dados.paraCondutorId);
    if (!recebe || !dentroDoEscopo(recebe, escopo)) {
      throw new NotFoundException('Condutor não encontrado.');
    }
    const motivo = motivoNaoPodeReceber(recebe, agora);
    if (motivo) throw new UnprocessableEntityException(motivo);

    const { encerrada, aberta, decisao } = await this.repo.passar(dados, agora);
    await this.auditoria.registrar({
      atorId: sessao ? atorId(sessao) : (quem as string),
      acao: 'posse.passada',
      entidade: 'veiculo',
      entidadeId: dados.veiculoId,
      dados: {
        de: encerrada?.condutorId ?? null,
        para: dados.paraCondutorId,
        km: dados.km ?? null,
        fixo: dados.fixo,
        decisao: decisao.acao,
      },
    });
    return { encerrada, aberta, motivo: decisao.motivo };
  }
}
