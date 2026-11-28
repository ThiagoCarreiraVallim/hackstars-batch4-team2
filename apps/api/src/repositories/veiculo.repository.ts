import type { PrismaClient, veiculos } from '@prisma/client';

export type Veiculo = veiculos;

/** Acesso ao banco: só consultas, sem regra de negócio. */
export class VeiculoRepository {
  constructor(private readonly db: Pick<PrismaClient, 'veiculos'>) {}

  listar(): Promise<Veiculo[]> {
    return this.db.veiculos.findMany({ orderBy: { placa: 'asc' } });
  }

  buscarPorId(id: string): Promise<Veiculo | null> {
    return this.db.veiculos.findUnique({ where: { id } });
  }
}
