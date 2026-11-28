import { describe, expect, it, vi } from 'vitest';
import type { Veiculo } from '../repositories/veiculo.repository';
import { VeiculoController } from './veiculo.controller';

const veiculo = { id: '3f2b8c1e-9d4a-4c55-8b1e-2a6f7d9c0e11' } as Veiculo;
const service = {
  listar: vi.fn().mockResolvedValue([veiculo]),
  buscarPorId: vi.fn().mockResolvedValue(veiculo),
};
const controller = new VeiculoController(service);

describe('veiculo.controller', () => {
  it('lista', async () => {
    const res = { json: vi.fn() };
    await controller.listar({} as never, res as never);
    expect(res.json).toHaveBeenCalledWith([veiculo]);
  });
  it('rejeita id inválido sem chamar o service', async () => {
    const res = { json: vi.fn() };
    await expect(
      controller.buscarPorId({ params: { id: 'x' } } as never, res as never),
    ).rejects.toMatchObject({ status: 400 });
    expect(service.buscarPorId).not.toHaveBeenCalled();
  });
});
