import type { Restricao } from '@frota/auth';
import { escolherRegraAbastecimento } from '@frota/domain';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditoriaService } from '../core/auditoria.service';
import { diferencas } from '../veiculos/veiculos.service';
import { RegrasAbastecimentoRepositorio } from './regras-abastecimento.repositorio';
import type {
  AtualizarRegra,
  AtualizarTanque,
  CapacidadeVeiculo,
  CriarRegra,
  CriarTanque,
  FiltrosRegras,
  FiltrosTanques,
  FiltrosTanquesVeiculos,
  RegraResposta,
} from './regras-abastecimento.schema';

@Injectable()
export class RegrasAbastecimentoService {
  constructor(
    private readonly repo: RegrasAbastecimentoRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  listar(filtros: FiltrosRegras) {
    return this.repo.listar(filtros);
  }

  async detalhe(id: string) {
    const regra = await this.repo.porId(id);
    if (!regra) throw new NotFoundException('Regra de abastecimento não encontrada.');
    return regra;
  }

  /** A regra que vale para o veículo agora: veículo > filial > geral. */
  async vigente(veiculoId: string): Promise<RegraResposta> {
    const veiculo = await this.repo.veiculo(veiculoId);
    if (!veiculo) throw new NotFoundException('Veículo não encontrado.');
    const regra = escolherRegraAbastecimento(await this.repo.listar({ ativo: true }), veiculo);
    if (!regra) throw new NotFoundException('Nenhuma regra ativa para o veículo.');
    return regra;
  }

  async criar(dados: CriarRegra, atorId: string, agora = new Date()) {
    if (dados.veiculoId && !(await this.repo.veiculo(dados.veiculoId))) {
      throw new BadRequestException('veiculo_id não existe.');
    }
    const regra = await this.repo.criar(dados, atorId, agora);
    await this.auditoria.registrar({
      atorId,
      acao: 'regra_abastecimento.criada',
      entidade: 'regra_abastecimento',
      entidadeId: regra.id,
      dados: { depois: regra },
    });
    return regra;
  }

  async atualizar(id: string, dados: AtualizarRegra, atorId: string, agora = new Date()) {
    const antes = await this.detalhe(id);
    const inicio = dados.horaInicio ?? antes.horaInicio;
    const fim = dados.horaFim ?? antes.horaFim;
    if (inicio >= fim) throw new BadRequestException('hora_inicio deve ser antes de hora_fim.');
    const depois = await this.repo.atualizar(id, dados, atorId, agora);
    if (!depois) throw new NotFoundException('Regra de abastecimento não encontrada.');
    await this.auditoria.registrar({
      atorId,
      acao:
        dados.ativo === false ? 'regra_abastecimento.desativada' : 'regra_abastecimento.atualizada',
      entidade: 'regra_abastecimento',
      entidadeId: id,
      dados: { mudancas: diferencas(antes, depois) },
    });
    return depois;
  }

  /** Regra nunca é apagada (histórico do Prime): DELETE só desativa. */
  desativar(id: string, atorId: string, agora = new Date()) {
    return this.atualizar(id, { ativo: false }, atorId, agora);
  }

  tanques(filtros: FiltrosTanques) {
    return this.repo.tanques(filtros);
  }

  async tanque(id: string) {
    const tanque = await this.repo.tanquePorId(id);
    if (!tanque) throw new NotFoundException('Tanque do modelo não encontrado.');
    return tanque;
  }

  async criarTanque(dados: CriarTanque, atorId: string, agora = new Date()) {
    const tanque = await this.repo.criarTanque(dados, agora);
    await this.auditoria.registrar({
      atorId,
      acao: 'tanque_modelo.criado',
      entidade: 'tanque_modelo',
      entidadeId: tanque.id,
      dados: { depois: tanque },
    });
    return tanque;
  }

  async atualizarTanque(id: string, dados: AtualizarTanque, atorId: string, agora = new Date()) {
    const antes = await this.tanque(id);
    const depois = await this.repo.atualizarTanque(id, dados, agora);
    if (!depois) throw new NotFoundException('Tanque do modelo não encontrado.');
    await this.auditoria.registrar({
      atorId,
      acao: 'tanque_modelo.atualizado',
      entidade: 'tanque_modelo',
      entidadeId: id,
      dados: { mudancas: diferencas(antes, depois) },
    });
    return depois;
  }

  async removerTanque(id: string, atorId: string) {
    const antes = await this.tanque(id);
    if (!(await this.repo.removerTanque(id))) {
      throw new NotFoundException('Tanque do modelo não encontrado.');
    }
    await this.auditoria.registrar({
      atorId,
      acao: 'tanque_modelo.removido',
      entidade: 'tanque_modelo',
      entidadeId: id,
      dados: { antes },
    });
    return antes;
  }

  // --- tanque por veículo ----------------------------------------------------------------

  tanquesVeiculos(filtros: FiltrosTanquesVeiculos, area: Restricao) {
    return this.repo.tanquesVeiculos(filtros, area);
  }

  /** Grava `veiculos.capacidade_tanque_l` (null = usa a do modelo) com auditoria antes/depois. */
  async definirTanqueVeiculo(
    veiculoId: string,
    { capacidadeTanqueL }: CapacidadeVeiculo,
    atorId: string,
    agora = new Date(),
  ) {
    const antes = await this.repo.tanqueVeiculo(veiculoId);
    if (!antes) throw new NotFoundException('Veículo não encontrado.');
    const depois = await this.repo.definirTanqueVeiculo(veiculoId, capacidadeTanqueL, agora);
    if (!depois) throw new NotFoundException('Veículo não encontrado.');
    await this.auditoria.registrar({
      atorId,
      acao: 'veiculo.tanque_alterado',
      entidade: 'veiculo',
      entidadeId: veiculoId,
      dados: {
        placa: antes.placa,
        antes: { capacidadeTanqueL: antes.capacidadeVeiculoL },
        depois: { capacidadeTanqueL: depois.capacidadeVeiculoL },
        capacidadeModeloL: depois.capacidadeModeloL,
      },
    });
    return depois;
  }
}
