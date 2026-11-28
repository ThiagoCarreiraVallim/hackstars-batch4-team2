import { describe, expect, it, vi } from 'vitest';
import { VeiculoRepository } from './veiculo.repository';

describe('veiculo.repository', () => {
  const veiculos = {
    findMany: vi.fn().mockResolvedValue([]),
    findUnique: vi.fn().mockResolvedValue(null),
  };
  const repo = new VeiculoRepository({ veiculos } as never);

  it('lista ordenado por placa', async () => {
    await repo.listar();
    expect(veiculos.findMany).toHaveBeenCalledWith({ orderBy: { placa: 'asc' } });
  });
  it('busca por id', async () => {
    await repo.buscarPorId('x');
    expect(veiculos.findUnique).toHaveBeenCalledWith({ where: { id: 'x' } });
  });
});
