import { normalizarPlaca, placaValida } from '@frota/domain';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditoriaService } from '../core/auditoria.service';
import { VeiculosRepositorio } from './veiculos.repositorio';
import type {
  AtualizarVeiculo,
  CriarVeiculo,
  FiltrosVeiculos,
  VeiculoResposta,
} from './veiculos.schema';

/** Regras de aplicação de veículos. Regra de negócio pura vai para @frota/domain. */
@Injectable()
export class VeiculosService {
  constructor(
    private readonly repo: VeiculosRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  listar(filtros: FiltrosVeiculos): Promise<VeiculoResposta[]> {
    return this.repo.listar(filtros);
  }

  async detalhe(id: string): Promise<VeiculoResposta> {
    const veiculo = await this.repo.porId(id);
    if (!veiculo) throw new NotFoundException('Veículo não encontrado.');
    return veiculo;
  }

  async porPlaca(placa: string): Promise<VeiculoResposta> {
    if (!placaValida(placa)) throw new BadRequestException('Placa inválida.');
    const veiculo = await this.repo.porPlaca(normalizarPlaca(placa));
    if (!veiculo) throw new NotFoundException('Veículo não encontrado.');
    return veiculo;
  }

  async criar(dados: CriarVeiculo, atorId: string, agora = new Date()): Promise<VeiculoResposta> {
    const veiculo = await this.repo.criar(dados, agora);
    await this.auditoria.registrar({
      atorId,
      acao: 'veiculo.criado',
      entidade: 'veiculo',
      entidadeId: veiculo.id,
      dados: { depois: veiculo },
    });
    return veiculo;
  }

  async atualizar(
    id: string,
    dados: AtualizarVeiculo,
    atorId: string,
    agora = new Date(),
  ): Promise<VeiculoResposta> {
    const antes = await this.detalhe(id);
    const depois = await this.repo.atualizar(id, dados, agora);
    if (!depois) throw new NotFoundException('Veículo não encontrado.');
    await this.auditoria.registrar({
      atorId,
      acao: 'veiculo.atualizado',
      entidade: 'veiculo',
      entidadeId: id,
      dados: { mudancas: diferencas(antes, depois) },
    });
    return depois;
  }
}

/** Só os campos que mudaram: { campo: { antes, depois } }. */
export function diferencas<T extends object>(antes: T, depois: T) {
  const saida: Record<string, { antes: unknown; depois: unknown }> = {};
  for (const chave of Object.keys(depois) as (keyof T)[]) {
    if (chave === 'atualizadoEm') continue;
    if (JSON.stringify(antes[chave]) !== JSON.stringify(depois[chave])) {
      saida[chave as string] = { antes: antes[chave], depois: depois[chave] };
    }
  }
  return saida;
}
