import { HttpError } from '../lib/errors';
import type { Veiculo, VeiculoRepository } from '../repositories/veiculo.repository';

/** Regras do caso de uso; não conhece HTTP nem Prisma. */
export class VeiculoService {
  constructor(private readonly repo: Pick<VeiculoRepository, 'listar' | 'buscarPorId'>) {}

  listar(): Promise<Veiculo[]> {
    return this.repo.listar();
  }

  async buscarPorId(id: string): Promise<Veiculo> {
    const veiculo = await this.repo.buscarPorId(id);
    if (!veiculo) throw new HttpError(404, 'Veículo não encontrado');
    return veiculo;
  }
}
