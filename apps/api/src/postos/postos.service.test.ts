import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PostosRepositorio } from './postos.repositorio';
import { PostosService } from './postos.service';

describe('PostosService', () => {
  const repo = {
    listar: vi.fn().mockResolvedValue([]),
    porId: vi.fn().mockResolvedValue(null),
  };
  const servico = new PostosService(repo as unknown as PostosRepositorio);

  it('lista repassa os filtros', async () => {
    await servico.listar({ limite: 10, offset: 0, produto: 'gasolina' });
    expect(repo.listar).toHaveBeenCalledWith({ limite: 10, offset: 0, produto: 'gasolina' });
  });

  it('detalhe inexistente = 404', async () => {
    await expect(servico.detalhe('x')).rejects.toBeInstanceOf(NotFoundException);
    repo.porId.mockResolvedValueOnce({ id: 'p1' });
    await expect(servico.detalhe('p1')).resolves.toEqual({ id: 'p1' });
  });
});
