import { BadRequestException, Injectable } from '@nestjs/common';
import { repetido, type Repetido } from '../comum/idempotencia.interceptor';
import { AuditoriaService } from '../core/auditoria.service';
import { UtilizacoesRepositorio } from './utilizacoes.repositorio';
import type {
  CriarUtilizacao,
  FiltrosPosses,
  FiltrosUtilizacoes,
  Passagem,
  PassagemResposta,
  PosseResposta,
  UtilizacaoRegistrada,
  UtilizacaoResposta,
} from './utilizacoes.schema';

@Injectable()
export class UtilizacoesService {
  constructor(
    private readonly repo: UtilizacoesRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  listar(filtros: FiltrosUtilizacoes): Promise<UtilizacaoResposta[]> {
    return this.repo.listar(filtros);
  }

  posses(filtros: FiltrosPosses): Promise<PosseResposta[]> {
    return this.repo.posses(filtros);
  }

  /** "Peguei" / "devolvi". Na saída, itinerário e finalidade são obrigatórios. */
  async registrar(
    dados: CriarUtilizacao,
    ator: string,
    agora = new Date(),
  ): Promise<UtilizacaoRegistrada | Repetido<UtilizacaoRegistrada>> {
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
      atorId: ator,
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

  /** Passa o veículo a outro condutor: encerra a posse atual e abre a do próximo. */
  async passar(dados: Passagem, ator: string, agora = new Date()): Promise<PassagemResposta> {
    const { encerrada, aberta, decisao } = await this.repo.passar(dados, agora);
    await this.auditoria.registrar({
      atorId: ator,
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
