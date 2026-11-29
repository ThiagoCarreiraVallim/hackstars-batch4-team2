import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import type { EstruturaRepositorio } from './estrutura.repositorio';
import type { FilialResposta, SubunidadeResposta } from './estrutura.schema';
import { EstruturaService } from './estrutura.service';

const GESTAO: Autenticado = {
  ...SERVICO,
  tipo: 'pessoa',
  logtoId: 'sub-1',
  papel: 'gestao_frota',
  papeis: ['gestao_frota'],
};

const AGORA = new Date('2026-11-28T12:00:00Z');
const FILIAL: FilialResposta = {
  id: '7a000000-0000-4000-8000-000000000001',
  empresaId: null,
  nome: 'Sinop',
  cidade: 'Sinop',
  uf: 'MT',
  unidadePrime: null,
  veiculos: 3,
  simulado: true,
  criadoEm: AGORA,
  atualizadoEm: AGORA,
};
const AREA: SubunidadeResposta = {
  id: 'e2000000-0000-4000-8000-000000000006',
  tipo: 'centro_custo',
  codigo: 'servicos',
  nome: 'Serviços',
  paiId: null,
  filialId: null,
  ativo: true,
  veiculos: 0,
  simulado: true,
  criadoEm: AGORA,
  atualizadoEm: AGORA,
};

describe('EstruturaService', () => {
  let repo: Record<string, ReturnType<typeof vi.fn>>;
  let registrar: ReturnType<typeof vi.fn>;
  let servico: EstruturaService;

  beforeEach(() => {
    repo = {
      empresas: vi.fn().mockResolvedValue([]),
      empresaPorId: vi.fn().mockResolvedValue(null),
      filiais: vi.fn().mockResolvedValue([FILIAL]),
      filialPorId: vi.fn(async (id: string) => (id === FILIAL.id ? { ...FILIAL } : null)),
      criarFilial: vi.fn(async () => FILIAL),
      atualizarFilial: vi.fn(async () => ({ ...FILIAL, nome: 'Sinop Centro' })),
      departamentos: vi.fn().mockResolvedValue([]),
      subunidades: vi.fn().mockResolvedValue([AREA]),
      subunidadePorId: vi.fn(async (id: string) => (id === AREA.id ? { ...AREA } : null)),
      criarSubunidade: vi.fn(async () => AREA),
      atualizarSubunidade: vi.fn(async () => ({ ...AREA, ativo: false })),
    };
    registrar = vi.fn().mockResolvedValue(undefined);
    servico = new EstruturaService(
      repo as unknown as EstruturaRepositorio,
      { registrar } as unknown as AuditoriaService,
    );
  });

  it('404 de empresa, filial e subunidade', async () => {
    await expect(servico.empresa('x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(servico.filial('x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(servico.subunidade('x')).rejects.toBeInstanceOf(NotFoundException);
    expect(await servico.filiais({})).toEqual([FILIAL]);
    expect(await servico.empresas()).toEqual([]);
    expect(await servico.departamentos()).toEqual([]);
    expect(await servico.subunidades({})).toEqual([AREA]);
  });

  it('cria filial e corrige só com gestão de frota, com antes e depois', async () => {
    await servico.criarFilial({ nome: 'Sinop', cidade: 'Sinop', uf: 'MT' }, 'sub-1', AGORA);
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ acao: 'filial.criada' }));
    await servico.atualizarFilial(FILIAL.id, { nome: 'Sinop Centro' }, GESTAO, AGORA);
    expect(registrar).toHaveBeenLastCalledWith({
      atorId: 'sub-1',
      acao: 'filial.corrigida',
      entidade: 'filial',
      entidadeId: FILIAL.id,
      dados: {
        antes: FILIAL,
        depois: { ...FILIAL, nome: 'Sinop Centro' },
        mudancas: { nome: { antes: 'Sinop', depois: 'Sinop Centro' } },
      },
    });
    await expect(
      servico.atualizarFilial(FILIAL.id, { nome: 'x' }, { ...GESTAO, papeis: ['gestor_filial'] }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      servico.atualizarFilial(FILIAL.id, { empresaId: 'e-nao-existe' }, GESTAO),
    ).rejects.toBeInstanceOf(NotFoundException);
    repo.atualizarFilial!.mockResolvedValueOnce(null);
    await expect(servico.atualizarFilial(FILIAL.id, { nome: 'x' }, GESTAO)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('subunidade: pai precisa existir e não pode ser ela mesma', async () => {
    await expect(
      servico.criarSubunidade(
        { tipo: 'centro_custo', codigo: 'x', nome: 'X', ativo: true, paiId: 'nao-existe' },
        's',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    await servico.criarSubunidade(
      { tipo: 'centro_custo', codigo: 'x', nome: 'X', ativo: true, paiId: AREA.id },
      's',
    );
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ acao: 'subunidade.criada' }));
    await expect(
      servico.atualizarSubunidade(AREA.id, { paiId: AREA.id }, 's'),
    ).rejects.toBeInstanceOf(BadRequestException);
    const depois = await servico.atualizarSubunidade(AREA.id, { ativo: false }, 's');
    expect(depois.ativo).toBe(false);
    repo.atualizarSubunidade!.mockResolvedValueOnce(null);
    await expect(servico.atualizarSubunidade(AREA.id, { ativo: true }, 's')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
