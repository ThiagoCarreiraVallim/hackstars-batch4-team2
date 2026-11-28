import { describe, expect, it, vi } from 'vitest';
import { HttpError } from '../lib/errors';
import type { Veiculo } from '../repositories/veiculo.repository';
import { VeiculoService } from './veiculo.service';

const veiculo = { id: 'a', placa: 'ABC1D23' } as Veiculo;
const repo = (v: Veiculo | null) => ({
  listar: vi.fn().mockResolvedValue(v ? [v] : []),
  buscarPorId: vi.fn().mockResolvedValue(v),
});

describe('veiculo.service', () => {
  it('lista os veículos do repositório', async () => {
    expect(await new VeiculoService(repo(veiculo)).listar()).toEqual([veiculo]);
  });
  it('retorna o veículo encontrado', async () => {
    expect(await new VeiculoService(repo(veiculo)).buscarPorId('a')).toBe(veiculo);
  });
  it('lança 404 quando não existe', async () => {
    const promise = new VeiculoService(repo(null)).buscarPorId('x');
    await expect(promise).rejects.toBeInstanceOf(HttpError);
    await expect(promise).rejects.toMatchObject({ status: 404 });
  });
});
