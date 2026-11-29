import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import type { PostosRepositorio } from './postos.repositorio';
import { PostosService } from './postos.service';

const AGORA = new Date('2026-11-29T12:00:00Z');
const GESTAO: Autenticado = {
  ...SERVICO,
  tipo: 'pessoa',
  logtoId: 'sub-ana',
  papel: 'gestao_frota',
  papeis: ['gestao_frota'],
};

describe('PostosService', () => {
  const repo = {
    listar: vi.fn().mockResolvedValue([]),
    porId: vi.fn().mockResolvedValue(null),
    corrigir: vi.fn(),
  };
  const registrar = vi.fn().mockResolvedValue(undefined);
  const servico = new PostosService(
    repo as unknown as PostosRepositorio,
    { registrar } as unknown as AuditoriaService,
  );
  beforeEach(() => vi.clearAllMocks());

  it('lista repassa os filtros', async () => {
    await servico.listar({ limite: 10, offset: 0, produto: 'gasolina' });
    expect(repo.listar).toHaveBeenCalledWith({ limite: 10, offset: 0, produto: 'gasolina' });
  });

  it('detalhe inexistente = 404', async () => {
    await expect(servico.detalhe('x')).rejects.toBeInstanceOf(NotFoundException);
    repo.porId.mockResolvedValueOnce({ id: 'p1' });
    await expect(servico.detalhe('p1')).resolves.toEqual({ id: 'p1' });
  });

  it('corrige cadastro e grava os preços manuais com auditoria posto.corrigido', async () => {
    const antes = { id: 'p1', nome: 'Posto Trevo' };
    const depois = { id: 'p1', nome: 'Posto Trevo BR-163' };
    repo.porId.mockResolvedValueOnce(antes);
    repo.corrigir.mockResolvedValueOnce(depois);
    const r = await servico.corrigir(
      'p1',
      { nome: 'Posto Trevo BR-163', selo: 'boa', precos: { dieselS10: 6.09, etanol: 4.39 } },
      GESTAO,
      AGORA,
    );
    expect(r).toBe(depois);
    const manuais = [
      { produto: 'diesel_s10', preco: 6.09 },
      { produto: 'etanol', preco: 4.39 },
    ];
    expect(repo.corrigir).toHaveBeenCalledWith(
      'p1',
      { nome: 'Posto Trevo BR-163', selo: 'boa' },
      manuais,
      AGORA,
    );
    expect(registrar).toHaveBeenCalledWith({
      atorId: 'sub-ana',
      acao: 'posto.corrigido',
      entidade: 'posto',
      entidadeId: 'p1',
      dados: { antes, depois, precosManuais: manuais },
    });
  });

  it('só gestão de frota; posto inexistente = 404', async () => {
    await expect(
      servico.corrigir('p1', { nome: 'x' }, { ...GESTAO, papeis: ['diretoria'] }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(servico.corrigir('p1', { nome: 'x' }, GESTAO)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    repo.porId.mockResolvedValueOnce({ id: 'p1' });
    repo.corrigir.mockResolvedValueOnce(null);
    await expect(servico.corrigir('p1', { nome: 'x' }, GESTAO)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(registrar).not.toHaveBeenCalled();
  });
});
